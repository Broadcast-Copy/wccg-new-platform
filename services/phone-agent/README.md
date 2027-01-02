# WCCG phone agent

Answers the station's main line and listener hotline on LiveKit. It takes advertising
requests, voicemails and shoutouts, offers the song upload link by text, and can connect
a caller to a department. Everything it takes is filed by the `phone-message` edge function
into `phone_messages`, where the CRM routes it (migration 133). Staff read it at `/my/phone`.

**Not live.** No number points here. It is not part of the pnpm workspace, so publishing the
website neither builds nor starts it.

```
caller -> station number, forwarded -> Twilio number -> LiveKit -> this agent
                                                                      |
         staff <- /my/phone and CRM <- department routing <- phone-message edge function
```

## Check it

```
npm ci
npm run typecheck
npm test          # no keys needed; a scripted stand-in plays the model
```

## Settings

| Name | What it is |
| --- | --- |
| `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | The station's LiveKit project (set for you on LiveKit Cloud) |
| `PHONE_MESSAGE_URL` | `https://<project>.supabase.co/functions/v1/phone-message` |
| `PHONE_AGENT_KEY` | Long random value, the same one as in the edge function's secrets |
| `HOTLINE_NUMBER` | The Twilio number the hotline forwards to. Any other number is answered as the main line |
| `STAFF_HOURS` | Weekday hours for live transfers, Fayetteville time. Default `9-17`; empty turns transfers off |

The edge function's own secrets are listed in `supabase/functions/phone-message/index.ts`.

## Going live, in order

Each step needs the owner's yes.

1. Apply migration 133, deploy `phone-message` with `verify_jwt` off, and publish the website.
   Deploy the function and the website from the same commit.
2. On `/my/phone`, press **Departments** and add people to each one.
3. Buy two Twilio numbers, connect them to LiveKit by SIP trunk, and add a dispatch rule that
   sends calls to the agent named `wccg-phone`. For live transfers, turn on Call Transfer
   (SIP REFER) and PSTN Transfer on the Twilio trunk.
4. Deploy this folder with `lk agent create`, then call both Twilio numbers as each kind of caller.
   The conversation itself has not been tested with a real model yet; do it here.
5. Register the station for texting (A2P 10DLC). Set the `TWILIO_*` secrets and `SONG_UPLOAD_URL`
   only after that is approved and the upload page is live. Until then song callers are filed
   for the Music team and told they will hear back.
6. Forward the station's numbers. Undo by turning forwarding off at the phone company.

## Rules it follows

- Both greetings say the line is automated and recorded. The hotline's also says calls may be
  aired (47 CFR 73.1206), and each shoutout keeps the caller's yes or no to airing.
- One text per call, only after a clear yes, only to the US number calling, with STOP wording.
- It never gives prices.
- A caller who talks and hangs up before leaving a message is still filed.
- Calls end after 10 minutes.
