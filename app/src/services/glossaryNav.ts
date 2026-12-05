import type { HelpTopicId } from '@/data/helpGlossary';

type GlossaryOpener = (topicId?: HelpTopicId) => void;

let registeredOpener: GlossaryOpener | null = null;

export function registerGlossaryOpener(opener: GlossaryOpener | null): void {
  registeredOpener = opener;
}

export function canOpenGlossaryTopic(): boolean {
  return registeredOpener !== null;
}

export function openGlossaryTopic(topicId?: HelpTopicId): void {
  if (registeredOpener) {
    registeredOpener(topicId);
  }
}
