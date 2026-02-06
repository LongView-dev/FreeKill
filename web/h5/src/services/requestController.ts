import type { ActiveRequest } from "../types/gateway";

const trackedCommands = new Set([
  "PlayCard",
  "AskForUseActiveSkill",
  "AskForUseCard",
  "AskForResponseCard",
  "AskForChoice",
  "AskForChoices",
  "AskForCardChosen",
]);

export class RequestController {
  private current: ActiveRequest | null = null;

  handleNotify(command: string, data: unknown, isRequest: boolean): ActiveRequest | null {
    if (command === "CancelRequest") {
      this.current = null;
      return null;
    }

    if (!trackedCommands.has(command)) {
      return this.current;
    }

    this.current = {
      command,
      data,
      isRequest,
      startedAt: Date.now(),
    };
    return this.current;
  }

  getCurrent(): ActiveRequest | null {
    return this.current;
  }

  clear(): void {
    this.current = null;
  }

  static extractChoiceOptions(data: unknown): string[] {
    if (!Array.isArray(data) || data.length < 1 || !Array.isArray(data[0])) {
      return [];
    }
    return (data[0] as unknown[]).filter((it): it is string => typeof it === "string");
  }

  static extractMultiChoiceOptions(data: unknown): { choices: string[]; min: number; max: number } {
    if (!Array.isArray(data) || data.length < 3) {
      return { choices: [], min: 0, max: 0 };
    }

    const choices = (data[0] as unknown[]).filter((it): it is string => typeof it === "string");
    const range = data[2];
    if (!Array.isArray(range) || range.length < 2) {
      return { choices, min: 0, max: choices.length };
    }

    const min = Number(range[0] ?? 0);
    const max = Number(range[1] ?? choices.length);
    return { choices, min, max };
  }

  static extractChooseCardOptions(data: unknown): number[] {
    if (!data || typeof data !== "object") return [];
    const cardData = (data as Record<string, unknown>).card_data;
    if (!Array.isArray(cardData)) return [];

    const ids: number[] = [];
    for (const area of cardData) {
      if (!Array.isArray(area) || area.length < 2 || !Array.isArray(area[1])) continue;
      for (const id of area[1]) {
        if (typeof id === "number") ids.push(id);
      }
    }
    return ids;
  }
}
