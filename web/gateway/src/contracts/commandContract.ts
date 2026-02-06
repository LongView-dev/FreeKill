import { readFileSync } from "node:fs";

export interface CommandContract {
  version: string;
  clientCommands: string[];
  coreRequestCommands: string[];
  serverCommands: string[];
}

export function loadCommandContract(): CommandContract {
  const contractPath = new URL("../../../contracts/web_command_contract.json", import.meta.url);
  const content = readFileSync(contractPath, "utf8");
  return JSON.parse(content) as CommandContract;
}
