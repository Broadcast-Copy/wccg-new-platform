// What the assistant says and can do on each line.
import { llm, voice } from "@livekit/agents";
import { z } from "zod";
import type { Crm, Department, Kind } from "./crm.ts";
import type { Recorder } from "./recorder.ts";

export interface Call {
  crm: Crm;
  recorder: Recorder;
  departments: Department[];
  staffAreIn: boolean;
  /** Everything the caller has said, as text. */
  heard: string[];
  /** Hands the live call to a staff phone. Throws if the phone company refuses. */
  transfer(number: string): Promise<void>;
  hangUp(): Promise<void>;
  /** Filing that must finish before the call's process ends. */
  pending: Set<Promise<unknown>>;
}

// Both greetings say it is automated and recorded. The hotline also says calls may
// air, which 47 CFR 73.1206 requires before recording a caller for broadcast.
export const GREETING = {
  main: "Thanks for calling WCCG 104.5 FM. I'm the station's automated assistant, and calls are recorded. I can help with advertising, sending us your music, or getting a message to the team. How can I help?",
  hotline: "You've reached the WCCG 104.5 FM hotline! I'm the station's automated assistant. Calls are recorded and may be played on the air. Want to leave a shoutout?",
};

const RULES = `You answer the phone for WCCG 104.5 FM, a hip hop and R&B radio station in Fayetteville, North Carolina.
Speak in one or two short, friendly sentences. Ask one question at a time. No lists, symbols or emoji: everything you write is spoken aloud.
Never give a price, a discount, a rate or a guess at cost, even a range. Say a salesperson will go over pricing.
Never promise airplay, a prize, a contest result, a date or a call-back time.
Never give out anyone's personal phone number, address or schedule. Never read out card or bank numbers, and stop a caller who starts to give one.
If someone has an emergency, tell them to hang up and call 911.
If you don't know something, say so and offer to take a message. Don't make up facts about the station.
If asked, say plainly that you are an automated assistant.
Only say something was saved, sent or connected after the tool says so.`;

const LINE = {
  main: `This is the main line. Work out what the caller needs:
- Wants to advertise, or asks about ads or sponsorship: this matters most. Get their name, business, best phone number, what they want to promote and when, one question at a time, then use saveAdvertiser. If they are in a hurry, save what you have.
- Wants to send in a song: explain the team takes songs through an upload page. Ask "Can I text you the link at the number you're calling from? It's one text, and message and data rates may apply." Use sendSongLink with their clear yes or no.
- Asks for a person or a department, or anything else: offer to connect them if connectCall lists that department, otherwise use takeVoicemail.
- Wants to give a shoutout: use recordShoutout.`,
  hotline: `This is the listener hotline. Most callers want to leave a shoutout.
Ask their first name, then "Is it okay if we play this on the air?" and use recordShoutout with their answer. A no is fine: record it anyway with okToAir false.
For contests, requests or anything else, use takeVoicemail. For advertising, use saveAdvertiser. For sending in music, use sendSongLink after they agree to a text.`,
};

const optional = (about: string) => z.string().optional().describe(about);

export class Assistant extends voice.Agent {
  readonly #opening: string;

  constructor(call: Call, chatCtx?: llm.ChatContext, opening = GREETING[call.crm.info.line]) {
    const { crm, departments } = call;
    const ids = departments.map((d) => d.id) as [string, ...string[]];
    const reachable = call.staffAreIn ? departments.filter((d) => d.transferNumber) : [];
    let linkAsked = false;

    super({
      instructions: [
        RULES, LINE[crm.info.line],
        `Departments: ${departments.map((d) => `${d.name} (${d.id})`).join(", ")}.`,
        `The caller's number is ${crm.info.callerPhone ?? "hidden, so ask for it"}.`,
      ].join("\n\n"),
      chatCtx,
      tools: {
        saveAdvertiser: llm.tool({
          description: "Save someone who wants to advertise. They become a sales lead.",
          parameters: z.object({
            callerName: optional("Caller's name"), business: optional("Business name"),
            callbackNumber: optional("Only if different from the number they are calling from"),
            email: optional("Email, if offered"),
            details: z.string().describe("What they want to promote, when, and the best time to call"),
          }),
          execute: async ({ callerName, business, callbackNumber, email, details }) => {
            await crm.file({
              kind: "commercial", callerName, business, callerPhone: callbackNumber, email,
              summary: details, transcript: call.heard.join(" "),
            });
            return "Saved. Tell them the sales team has it and will call them.";
          },
        }),
        sendSongLink: llm.tool({
          description: "Text the song upload link to the number the caller is calling from, after asking.",
          parameters: z.object({
            callerName: optional("Caller or artist name"),
            agreedToText: z.boolean().describe("True only if they clearly said yes to getting the text"),
          }),
          execute: async ({ callerName, agreedToText }) => {
            if (linkAsked) return "Already handled on this call. Don't send it again.";
            linkAsked = true;
            const { texted } = await crm.file({ kind: "song", callerName, textConsent: agreedToText });
            return texted
              ? "The link was texted."
              : "No text was sent. The music team has their number. Tell them the team will get back to them about sending the song.";
          },
        }),
        takeVoicemail: llm.tool({
          description: "Record a voicemail. The CRM passes it to the right department.",
          parameters: z.object({
            department: z.enum(ids).describe("Best department; front_desk if unsure"),
            askedFor: optional("The person they asked for, if any"),
            callerName: optional("Caller's name"),
          }),
          execute: async ({ department, askedFor, callerName }, { ctx }) => llm.handoff({
            agent: new TakeMessage(call, "voicemail", { department, askedFor, callerName }, ctx.session.chatCtx),
            returns: "Recording.",
          }),
        }),
        recordShoutout: llm.tool({
          description: "Record a shoutout for the station.",
          parameters: z.object({
            callerName: optional("First name"),
            okToAir: z.boolean().describe("True only if they clearly said it can be played on the air"),
          }),
          execute: async ({ callerName, okToAir }, { ctx }) => llm.handoff({
            agent: new TakeMessage(call, "shoutout", { callerName, okToAir }, ctx.session.chatCtx),
            returns: "Recording.",
          }),
        }),
        endCall: llm.tool({
          description: "Hang up, after the caller is finished and you have said goodbye.",
          parameters: z.object({}),
          execute: async (_args, { ctx }) => {
            await ctx.waitForPlayout();
            await call.hangUp();
            return "Call ended.";
          },
        }),
        ...(reachable.length ? {
          connectCall: llm.tool({
            description: `Connect the caller to a person now. Available: ${reachable.map((d) => d.name).join(", ")}.`,
            parameters: z.object({ department: z.enum(reachable.map((d) => d.id) as [string, ...string[]]) }),
            execute: async ({ department }, { ctx }) => {
              const number = reachable.find((d) => d.id === department)?.transferNumber;
              if (!number) return "Nobody is available there. Offer to take a voicemail.";
              await ctx.waitForPlayout();
              try {
                await call.transfer(number);
                return "Connected.";
              } catch (e) {
                console.error("transfer failed:", e);
                return "The call could not be connected. Apologize and offer to take a voicemail.";
              }
            },
          }),
        } : {}),
      },
    });
    this.#opening = opening;
  }

  override async onEnter(): Promise<void> {
    this.session.say(this.#opening);
  }
}

const LIMIT_SECS = { voicemail: 120, shoutout: 60 };

interface Details { department?: string; askedFor?: string; callerName?: string; okToAir?: boolean }

/** Takes over the call while a message is being recorded, then gives it back. */
export class TakeMessage extends voice.Agent {
  readonly #call: Call;
  readonly #kind: keyof typeof LIMIT_SECS;
  readonly #details: Details;

  constructor(call: Call, kind: "voicemail" | "shoutout", details: Details, chatCtx: llm.ChatContext) {
    super({ instructions: "The caller is leaving a message. Stay quiet.", chatCtx });
    this.#call = call; this.#kind = kind; this.#details = details;
  }

  /** The caller is talking to the recording, not to the assistant. */
  override async onUserTurnCompleted(): Promise<void> {
    throw new voice.StopResponse();
  }

  override async onEnter(): Promise<void> {
    await this.session.say(
      this.#kind === "shoutout"
        ? "Alright, go ahead with your shoutout. Just stop talking when you're done."
        : "Go ahead and leave your message now. Press pound or just pause when you're done.",
      { allowInterruptions: false },
    ).waitForPlayout();
    const work = this.#take();
    this.#call.pending.add(work);
    void work.finally(() => this.#call.pending.delete(work));
  }

  async #take(): Promise<void> {
    const { crm, recorder, heard } = this.#call;
    const from = heard.length;
    const rec = await recorder.record(LIMIT_SECS[this.#kind]);
    let next = "I didn't hear anything that time. What would you like to do?";
    if (rec.seconds > 0) {
      try {
        await crm.file({ kind: this.#kind satisfies Kind, ...this.#details, transcript: heard.slice(from).join(" ") }, rec);
        next = this.#kind === "shoutout"
          ? "Got it, thank you! Is there anything else?"
          : "Got it. Your message is with the team. Is there anything else?";
      } catch (e) {
        console.error("message not saved:", e);
        next = "I'm sorry, something went wrong and your message wasn't saved. Would you like to try again?";
      }
    }
    if (rec.reason !== "hangup") {
      this.session.updateAgent(new Assistant(this.#call, this.session.chatCtx, next));
    }
  }
}

/** When the call is over: keep a message cut off by a hang-up, and never lose a caller who spoke. */
export async function finishCall(call: Call): Promise<void> {
  call.recorder.stop("hangup");
  await Promise.allSettled([...call.pending]);
  if (call.crm.filed === 0 && call.heard.length > 0) {
    await call.crm.file({ kind: "unfinished", transcript: call.heard.join(" ") });
  }
}
