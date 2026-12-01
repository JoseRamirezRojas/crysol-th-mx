<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep clue model IDs, validation, labels, and the default in `src/lib/crossword/clue-models.ts` so UI and server callers cannot drift.
- Generate clues through the AI Gateway SDK inside server-only code, using each model's supported streaming surface; retain generated model contracts for type safety.
- Admin endpoints may check existing roles but must never bootstrap administrator privileges from an empty role table; this prevents account creation from granting control of the lexicon.
