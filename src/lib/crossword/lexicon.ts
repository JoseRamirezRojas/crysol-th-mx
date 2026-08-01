export const ALPHABET = "ABCDEFGHIJKLMNÑOPQRSTUVWXYZ";

export class TrieNode {
  children: Map<string, TrieNode> = new Map();
  isTerminal = false;
}

export class Lexicon {
  root = new TrieNode();

  constructor(words: Iterable<string>) {
    for (const raw of words) {
      const word = raw.trim().toUpperCase();
      if (word.length >= 3 && word.length <= 15) this.insert(word);
    }
  }

  insert(word: string) {
    let node = this.root;
    for (const char of word) {
      let next = node.children.get(char);
      if (!next) {
        next = new TrieNode();
        node.children.set(char, next);
      }
      node = next;
    }
    node.isTerminal = true;
  }

  contains(word: string) {
    let node: TrieNode | undefined = this.root;
    for (const char of word.toUpperCase()) {
      node = node.children.get(char);
      if (!node) return false;
    }
    return node.isTerminal;
  }
}

export function fromText(text: string) {
  return new Lexicon(text.split("\n"));
}
