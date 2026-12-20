import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { TextSelection } from '@milkdown/kit/prose/state';
import { Decoration, DecorationSet, type EditorView } from '@milkdown/kit/prose/view';

type Match = { from: number; to: number };

// Match contiguous text even across formatting marks, never across an image,
// hard break or block boundary. ProseMirror and JS both use UTF-16 offsets.
function matches(view: EditorView, query: string, matchCase: boolean): Match[] {
  if (!query) return [];
  const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), matchCase ? 'gu' : 'giu');
  const results: Match[] = [];
  view.state.doc.descendants((block, pos) => {
    if (!block.isTextblock) return;
    if (block.attrs.language === 'mermaid' && (view.nodeDOM(pos) as HTMLElement)?.querySelector('pre[hidden]')) return false;
    let text = '', start = pos + 1;
    function flush() {
      for (const hit of text.matchAll(pattern)) {
        const from = start + hit.index!;
        results.push({ from, to: from + hit[0].length });
      }
      text = '';
    }
    block.forEach((child, offset) => {
      if (child.isText) text += child.text;
      else { flush(); start = pos + 1 + offset + child.nodeSize; }
    });
    flush();
    return false;
  });
  return results;
}

const button = (id: string) => document.getElementById(id) as HTMLButtonElement;

export class FindPanel {
  private panel = document.getElementById('find-panel')!;
  private query = document.getElementById('find-query') as HTMLInputElement;
  private replacement = document.getElementById('find-replacement') as HTMLInputElement;
  private view?: EditorView;
  private doc?: ProseNode;
  private results: Match[] = [];
  private current = 0;
  private matchCase = false;

  constructor() {
    button('find').addEventListener('click', () => this.open(false));
    button('find-close').addEventListener('click', () => this.close(true));
    button('find-case').addEventListener('click', () => {
      this.matchCase = !this.matchCase;
      button('find-case').setAttribute('aria-pressed', String(this.matchCase));
      this.search();
    });
    button('find-prev').addEventListener('click', () => this.move(-1));
    button('find-next').addEventListener('click', () => this.move(1));
    button('replace').addEventListener('click', () => this.replace(false));
    button('replace-all').addEventListener('click', () => this.replace(true));
    this.query.addEventListener('input', () => this.search());
    document.addEventListener('diagram-visibility', () => this.search(false));
    document.addEventListener('keydown', event => {
      if (event.isComposing || !this.view || document.querySelector('dialog[open]')) return;
      const key = event.key.toLowerCase();
      const find = (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && (key === 'f' || event.code === 'KeyF');
      const replace = !event.shiftKey && ((event.ctrlKey && !event.altKey && (key === 'h' || event.code === 'KeyH'))
        || (event.metaKey && event.altKey && event.code === 'KeyF'));
      if (find || replace) this.open(replace);
      else if (this.panel.hidden) return;
      else if (key === 'escape') this.close(true);
      else if (key === 'f3' || (key === 'enter' && event.target === this.query)) this.move(event.shiftKey ? -1 : 1);
      else if (key === 'enter' && event.target === this.replacement) this.replace(false);
      else return;
      event.preventDefault(); event.stopPropagation();
    }, true);
  }

  // Recompute offsets after typing, undo/redo or external document changes.
  sync(view?: EditorView) {
    if (!view && !this.panel.hidden) this.close(false);
    this.view = view;
    if (view && view.state.doc !== this.doc) this.search(false);
  }

  private open(replace: boolean) {
    if (!this.view) return;
    const { doc, selection } = this.view.state;
    const selected = selection.$from.sameParent(selection.$to) && !selection.empty
      ? doc.textBetween(selection.from, selection.to, '\n', '\n') : '';
    if (this.panel.hidden || this.view.hasFocus() && selected) {
      if (selected && !selected.includes('\n')) this.query.value = selected;
      this.panel.hidden = false;
      button('find').setAttribute('aria-expanded', 'true');
      this.search(true, selection.from);
    }
    const input = replace && this.query.value ? this.replacement : this.query;
    input.focus({ preventScroll: true }); input.select();
  }

  private close(focus: boolean) {
    const match = this.results[this.current];
    this.panel.hidden = true;
    button('find').setAttribute('aria-expanded', 'false');
    this.results = []; this.doc = undefined;
    this.view?.setProps({ decorations: undefined });
    if (focus && this.view) {
      if (match) this.view.dispatch(this.view.state.tr.setSelection(TextSelection.create(this.view.state.doc, match.from, match.to)));
      this.view.focus();
    }
  }

  private search(reveal = true, start = 0) {
    if (this.panel.hidden || !this.view) return;
    this.doc = this.view.state.doc;
    this.results = matches(this.view, this.query.value, this.matchCase);
    this.current = Math.max(0, this.results.findIndex(match => match.from >= start));
    this.highlight(reveal);
  }

  private move(delta: number) {
    const count = this.results.length;
    if (!count) return;
    this.current = (this.current + delta + count) % count;
    this.highlight(true);
  }

  private highlight(reveal: boolean) {
    if (!this.view || !this.doc) return;
    const count = this.results.length;
    document.getElementById('find-count')!.textContent = count ? `${this.current + 1} of ${count}` : this.query.value ? 'No results' : '';
    for (const id of ['find-prev', 'find-next', 'replace', 'replace-all']) button(id).disabled = !count;
    const doc = this.doc;
    const decorations = DecorationSet.create(doc, this.results.map(({ from, to }, i) =>
      Decoration.inline(from, to, { class: i === this.current ? 'find-match find-current' : 'find-match' })));
    // View-only decorations never enter Markdown or the document undo history.
    this.view.setProps({ decorations: state => state.doc === doc ? decorations : null });
    if (reveal) this.view.dom.querySelector('.find-current')?.scrollIntoView({ block: 'center', inline: 'nearest' });
  }

  private replace(all: boolean) {
    const view = this.view, match = this.results[this.current];
    if (!view?.editable || view.composing || !match || this.doc !== view.state.doc) return;
    const value = this.replacement.value;
    const tr = view.state.tr;
    // Work backwards so earlier offsets stay valid. One dispatch = one host edit.
    for (const { from, to } of all ? [...this.results].reverse() : [match]) {
      if (tr.doc.textBetween(from, to) === value) continue;
      if (value) {
        const marks = tr.doc.resolve(from).nodeAfter?.marks;
        tr.replaceWith(from, to, view.state.schema.text(value, marks));
      } else tr.delete(from, to);
    }
    if (tr.docChanged) view.dispatch(tr);
    this.search(true, all ? 0 : match.from + value.length);
  }
}
