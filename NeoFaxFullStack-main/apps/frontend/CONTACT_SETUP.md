# Contact form delivery

The `/contact` page submits directly from the browser to Web3Forms using plain
`fetch`. No contact messages are saved in the NeoFax application database.

1. Create a Web3Forms form for the owner's Gmail address and confirm the address.
2. Set `NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY` in the ignored `apps/frontend/.env.local` for
   local development and in Vercel's environment settings for Preview and
   Production. Restart the frontend after changing local environment variables;
   redeploy Vercel after changing its environment settings. The access key is
   public to visitors by design, but do not commit it to git.
3. Enable **hCaptcha** as the required spam check in the Web3Forms form settings.
   The page uses Web3Forms' free, script-based hCaptcha integration and its
   `botcheck` honeypot; it needs no new npm package.
4. Submit one test message from the Codespaces port-5000 preview, then from
   the deployed `vercel.app` URL. Confirm success in the browser network response
   and actual arrival in Gmail Inbox, other tabs, or Spam. Some free hosted
   subdomains may be blocked; contact Web3Forms support if a deployed URL fails.

The browser's validation and honeypot are not server-enforced, and the old
backend per-IP rate limit no longer covers this form. Web3Forms applies its own
spam filtering and rate limits; a successful API response alone does not prove
that Gmail delivered the message.
