// WCCG phone agent: answers the main line and the listener hotline on LiveKit.
//   npm start          (see README.md for the settings it needs)
import { AutoSubscribe, cli, defineAgent, inference, type JobContext, type JobProcess, ServerOptions, voice } from "@livekit/agents";
import * as silero from "@livekit/agents-plugin-silero";
import { AudioStream, RoomEvent, type RemoteTrack, TrackKind } from "@livekit/rtc-node";
import { SipClient } from "livekit-server-sdk";
import { fileURLToPath } from "node:url";
import { Assistant, type Call, finishCall } from "./assistant.ts";
import { Crm } from "./crm.ts";
import { digits, staffAreIn } from "./hours.ts";
import { Recorder, SAMPLE_RATE } from "./recorder.ts";

const MAX_CALL_MS = 10 * 60_000;

const need = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
};

export default defineAgent({
  prewarm: async (proc: JobProcess) => {
    proc.userData.vad = await silero.VAD.load();
  },
  entry: async (ctx: JobContext) => {
    await ctx.connect(undefined, AutoSubscribe.AUDIO_ONLY);
    const caller = await ctx.waitForParticipant();
    const dialed = digits(caller.attributes["sip.trunkPhoneNumber"]);
    const crm = new Crm({
      callId: caller.attributes["sip.callID"] ?? ctx.room.name ?? ctx.job.id,
      line: dialed !== "" && dialed === digits(process.env.HOTLINE_NUMBER) ? "hotline" : "main",
      callerPhone: caller.attributes["sip.phoneNumber"] ?? null,
    }, need("PHONE_MESSAGE_URL"), need("PHONE_AGENT_KEY"));

    const recorder = new Recorder();
    const listen = async (track: RemoteTrack) => {
      if (track.kind !== TrackKind.KIND_AUDIO) return;
      for await (const frame of new AudioStream(track, SAMPLE_RATE, 1)) recorder.push(frame.data);
    };
    for (const pub of caller.trackPublications.values()) if (pub.track) void listen(pub.track);
    ctx.room.on(RoomEvent.TrackSubscribed, (track, _pub, who) => {
      if (who.identity === caller.identity) void listen(track);
    });
    ctx.room.on(RoomEvent.DtmfReceived, (_code, digit) => { if (digit === "#") recorder.stop("key"); });

    const call: Call = {
      crm, recorder, heard: [], pending: new Set(),
      departments: await crm.departments(),
      staffAreIn: staffAreIn(new Date(), process.env.STAFF_HOURS),
      transfer: async (number) => {
        const sip = new SipClient(need("LIVEKIT_URL").replace("wss://", "https://"), need("LIVEKIT_API_KEY"), need("LIVEKIT_API_SECRET"));
        await sip.transferSipParticipant(ctx.room.name ?? "", caller.identity, `tel:${number}`, { playDialtone: true });
        crm.filed++; // a person has it now, so it isn't an unfinished call
      },
      hangUp: () => ctx.deleteRoom(),
    };
    ctx.addShutdownCallback(() => finishCall(call));

    const session = new voice.AgentSession({
      vad: ctx.proc.userData.vad as silero.VAD,
      stt: new inference.STT({ model: "deepgram/nova-3", language: "en" }),
      llm: new inference.LLM({ model: "openai/gpt-4.1-mini" }),
      tts: new inference.TTS({ model: "deepgram/aura-2" }),
    });
    session.on(voice.AgentSessionEventTypes.UserInputTranscribed, (ev) => {
      if (ev.isFinal && ev.transcript.trim()) call.heard.push(ev.transcript.trim());
    });
    const timer = setTimeout(() => void ctx.deleteRoom(), MAX_CALL_MS);
    ctx.addShutdownCallback(async () => clearTimeout(timer));
    await session.start({ agent: new Assistant(call), room: ctx.room });
  },
});

cli.runApp(new ServerOptions({ agent: fileURLToPath(import.meta.url), agentName: "wccg-phone" }));
