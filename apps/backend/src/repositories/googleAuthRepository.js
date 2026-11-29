import { OAuth2Client } from "google-auth-library"
import { AppError } from "../utils/errors.js"

export async function verifyGoogleToken(idToken) {
  try {
    const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID)
    const ticket = await client.verifyIdToken({
      idToken,
      audience: process.env.GOOGLE_CLIENT_ID,
    })
    return ticket.getPayload()
  } catch (error) {
    throw new AppError("Invalid or expired Google token", 401)
  }
}
