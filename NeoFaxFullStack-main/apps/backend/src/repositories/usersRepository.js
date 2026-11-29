import { db } from "../config/db.js"


export async function registerUserTransaction(name, cleanEmail, hashedPassword, calories, protein, carbs, fat) {
  return db.tx(async t => {
    const user = await t.one(
      'INSERT INTO users (name, email, password) VALUES ($1, $2, $3) RETURNING id, name, email',
      [name, cleanEmail, hashedPassword]
    )
    let newGoal = null
    if (calories !== undefined && calories !== null) {
      newGoal = await t.one(
        'INSERT INTO goals (user_id, calories, protein, carbs, fat) VALUES ($1, $2, $3, $4, $5) RETURNING *',
        [user.id, calories, protein, carbs, fat]
      )
    }
    return { newUser: user, newGoal }
  })
}

export async function createGoogleUserWithGoalsTransaction(name, email, provider, providerUserId, calories, protein, carbs, fat) {
  return db.tx(async t => {
    const user = await t.one(
      'INSERT INTO users (name, email) VALUES ($1, $2) RETURNING id, name, email',
      [name, email]
    )
    await t.none(
      'INSERT INTO oauth_accounts (user_id, provider, provider_user_id) VALUES ($1, $2, $3)',
      [user.id, provider, providerUserId]
    )
    await t.one(
      'INSERT INTO goals (user_id, calories, protein, carbs, fat) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [user.id, calories, protein, carbs, fat]
    )
    return { newUser: user }
  })
}

export async function hasOAuthAccount(userId) {
  return db.oneOrNone('SELECT 1 FROM oauth_accounts WHERE user_id = $1', [userId])
}

export async function linkOAuthAccount({ userId, provider, providerUserId }) {
  return db.none(
    'INSERT INTO oauth_accounts (user_id, provider, provider_user_id) VALUES ($1, $2, $3)',
    [userId, provider, providerUserId]
  )
}

// Bind proof to the password hash and address that were actually verified.
// A concurrent password or email change must not authorize a stale proof.
export async function linkOAuthAccountVerified({ userId, provider, providerUserId, email, passwordHash }) {
  return db.tx(async t => {
    const user = await t.oneOrNone('SELECT id FROM users WHERE id = $1 AND email = $2 AND password = $3 FOR UPDATE', [userId, email, passwordHash])
    if (!user) return { rowCount: 0 }
    return t.result('INSERT INTO oauth_accounts (user_id, provider, provider_user_id) VALUES ($1, $2, $3)', [userId, provider, providerUserId])
  })
}

export async function findOAuthAccount(provider, providerUserId) {
  return db.oneOrNone(
    'SELECT user_id FROM oauth_accounts WHERE provider = $1 AND provider_user_id = $2',
    [provider, providerUserId]
  )
}



export async function findUserByEmail(email) {
  return db.oneOrNone('SELECT * FROM users WHERE email = $1', [email])
}

export async function findUserByEmailExceptId(email, userId) {
  return db.oneOrNone('SELECT id FROM users WHERE email = $1 AND id <> $2', [email, userId])
}

export async function findUserById(id) {
  return db.oneOrNone('SELECT id, name, email, password, password_changed_at, session_version FROM users WHERE id = $1', [id])
}

export async function updateUserPassword(userId, newHashedPassword) {
  return db.none('UPDATE users SET password = $1, password_changed_at = now(), session_version = session_version + 1 WHERE id = $2', [newHashedPassword, userId])
}

export async function updateUserEmail(userId, newEmail) {
  return db.one('UPDATE users SET email = $1 WHERE id = $2 RETURNING id, name, email', [newEmail, userId])
}

export async function saveEmailChange(userId, email, hash) {
  return db.none(`INSERT INTO email_change_requests (user_id, new_email, code_hash, expires_at, attempts)
    VALUES ($1, $2, $3, now() + interval '10 minutes', 0)
    ON CONFLICT (user_id) DO UPDATE SET new_email = EXCLUDED.new_email, code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at, attempts = 0`, [userId, email, hash])
}

export async function clearEmailChange(userId, hash) {
  return db.none('DELETE FROM email_change_requests WHERE user_id = $1 AND code_hash = $2', [userId, hash])
}

export async function confirmEmailChange(userId, verify) {
  return db.tx(async t => {
    // Lock the account first, so linking and email changes can be serialized.
    const user = await t.oneOrNone('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId])
    if (!user) return null
    const request = await t.oneOrNone('SELECT * FROM email_change_requests WHERE user_id = $1 AND expires_at > now() AND attempts < 5 FOR UPDATE', [userId])
    if (!request) return null
    await t.none('UPDATE email_change_requests SET attempts = attempts + 1 WHERE user_id = $1', [userId])
    if (!(await verify(request.code_hash))) return null
    const updated = await t.oneOrNone(`UPDATE users SET email = $2 WHERE id = $1
      AND NOT EXISTS (SELECT 1 FROM oauth_accounts WHERE user_id = $1)
      RETURNING id, name, email`, [userId, request.new_email])
    if (!updated) return null
    await t.none('DELETE FROM email_change_requests WHERE user_id = $1', [userId])
    return updated
  })
}

export async function deleteUser(userId){
  return db.result('DELETE FROM users WHERE id = $1', [userId])
}

export async function updateUserName(userId, newName){
   return db.one('UPDATE users SET name = $1 WHERE id = $2 RETURNING id, name', [newName, userId])
}
