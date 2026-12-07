import { Opus } from "@opusmn/sdk";

/**
 * Makes a simulated person write to the simulated Telegram bot of your test mode. Opus then delivers
 * `message.received` to your registered endpoint, and the server answers it. Needs an opus_test_ key.
 */
export async function simulate(opus: Opus, text = "Is my order ready?"): Promise<string> {
  const accounts = await opus.accounts.list({ provider: "telegram" });
  const bot = accounts.data[0];
  if (!bot) throw new Error("No Telegram account in this key's test mode. Use an opus_test_ key of an organization with test mode.");
  const queued = await opus.testHelpers.simulateMessage({ account_id: bot.id, name: "Bold", text });
  return `${queued.kind} from ${queued.from ?? "a simulated person"} queued for ${bot.id}`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(await simulate(new Opus(), process.argv[2]));
}
