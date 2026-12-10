// A whole paragraph typed in the command box, read as the commands in it: sentence by sentence,
// and inside a sentence at "and" or "then" when the parts make commands the app understands and
// the whole sentence doesn't ("add a table and two chairs downstage" is two adds).

import { COMMAND_GUIDE, stageInWords } from './commandGuide';
import type { Scene } from './scene';

// Words a command starts with; a part after "and" without one borrows the one before it.
const VERBS = /^(add|put|place|move|turn|face|make|walk|cross|paint|hide|show|lock|unlock|strike|remove|delete|group|set|rename|dress|give|describe|aim|look|see|caption|clear|light|dim|brighten)\b/i;

export function paragraphCommands(paragraph: string, understands: (text: string) => boolean): string[] {
  const sentences = paragraph
    .split(/(?<=[.!?;])\s+|[;\n]+/)
    .map((sentence) => sentence.trim().replace(/[.!?;,\s]+$/, ''))
    .filter((sentence) => sentence !== '');
  return sentences.flatMap((sentence) => {
    if (understands(sentence)) {
      return [sentence];
    }
    const parts = sentence
      .split(/,?\s+(?:and then|then|and)\s+|,\s+/i)
      .map((part) => part.trim())
      .filter((part) => part !== '');
    if (parts.length < 2) {
      return [sentence];
    }
    let verb = '';
    const commands = parts.map((part) => {
      const own = VERBS.exec(part);
      if (own) {
        verb = own[1].toLowerCase();
        return part;
      }
      const borrowed = verb ? `${verb} ${part}` : part;
      return understands(borrowed) || !understands(part) ? borrowed : part;
    });
    // Split only if it helps: at least one part reads as a command.
    return commands.some(understands) ? commands : [sentence];
  });
}

// Asking Claude (on claude.ai, free) for what the app couldn't read: a prompt with the paragraph
// and what's on stage now, and Claude's answer read back as commands.

export function paragraphPrompt(paragraph: string, scene: Scene): string {
  return `You're helping build a scene in Stage Sandbox, a 3D stage app driven by typed commands. Turn the description below into the commands that make it happen on the stage as it is now.

Answer with only one JSON object in a \`\`\`json code block, in this shape:

{
  "commands": ["add a table center stage", "Sam walks to the table"],
  "notes": ["anything in the description the commands can't show, as a short phrase"]
}

Rules:
${COMMAND_GUIDE}
- Keep what's already on stage unless the description asks to change or remove it, and refer to it by the names below. To start a new scene from scratch, begin with "clear the stage".

The stage now: ${stageInWords(scene)}

Description:
${paragraph.trim()}`;
}

// The commands (and notes) in Claude's answer, or what's wrong with it.
export function readCommandsAnswer(answer: string): { commands: string[]; notes: string[] } | { error: string } {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(answer);
  const text = fenced ? fenced[1] : answer.slice(answer.indexOf('{'), answer.lastIndexOf('}') + 1);
  try {
    const data = JSON.parse(text) as { commands?: unknown; notes?: unknown } | null;
    const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
    if (!data || !Array.isArray(data.commands) || !data.commands.some(isText)) {
      return { error: 'That answer has no commands in it. Paste Claude\'s whole reply, including the ```json block.' };
    }
    return {
      commands: data.commands.filter(isText).slice(0, 100),
      notes: Array.isArray(data.notes) ? data.notes.filter(isText) : [],
    };
  } catch {
    return { error: "That answer has no commands in it. Paste Claude's whole reply, including the ```json block." };
  }
}
