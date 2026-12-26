# Discover and publishing

Keep Butter #fff1a1, Paper #fffdf4, Ink #171717, pink #ff508c and lilac #d8beff. Respect Studio overrides. Barlow Condensed carries Butter headings. Geist handles input, controls and excerpts. Other themes retain their display faces.

A cover grid made every generated topic look like a finished community algorithm. Use a record sleeve beside each title instead. The selected sleeve pulls out a vinyl disc, tying the illustration to the act of choosing a mix. Align titles, rules and posts left. Keep the rest quiet.

    Desktop   Discover feeds   Search           Curators
              Source filter    Sort             Selected feed
              Cover + creator + preview         Read / Follow / Remix
              More feeds                        Posts / Rules

    Phone     Search + source + sort
              Sleeve + title + preview
              Selected preview opens as a sheet

The editor uses actual topic suggestions and the live count. Review the public title, cover, creator, rules and optional theme before publication. Keep personal history private. A fork keeps source attribution and is saved independently.

Use the existing PostgreSQL database. The product spec permits lexical retrieval first. A vector engine cannot create semantic meaning from hashed tokens. Test model-based retrieval against the same corpus before changing storage.

## Release checks

- [x] Public feeds precede generated collections in the default order. Search matches combinations of terms across names, descriptions, topics, required phrases and curator handles. Source filters reflect platforms in the stored library.
- [x] A preview loads at most three source-linked excerpts for the selected public revision. It reads the same corpus and ranks with the same rules as the editor. The server rejects private, removed, blocked and missing listings. The UI discards responses for prior selections.
- [x] Preview counts describe the ranked result set, capped at 60. Preview ignores the viewer’s interests, reactions, muted terms and platform choices. Opening the full feed applies them. The public rule set still enforces its own exclusions. Reader reactions are available in the full feed.
- [x] Publishing opens a review. Saving privately stays separate. Remixes keep their parent link and display changes. A private parent loses its public attribution link.
- [x] Production build passed. All 34 tests passed in isolated PostgreSQL schemas. The browser check used a local copy of the 78 previously imported posts. It covered creation, publication, preview, follow, rule changes, draft reload, private remix, Library filtering and narrow-screen navigation. No provider jobs ran.

## Scope

Discover currently filters up to 250 accessible algorithms from the reader response. Move search and sorting into SQL with cursor pagination before the catalog exceeds that limit. A source filter matches configured sources. It cannot guarantee a current post from that source. The local library reflects its original queries. A new algorithm does not expand the corpus.

PostgreSQL stores reactions and uses a full-text GIN index alongside a GiST index on normalized 96-dimensional cube vectors. The coordinates represent hashed words. A temporary Oxigraph store calculates feedback paths. The visual graph uses TF-IDF and cosine similarity on the ranked results. The ranking gate still requires a topic or expanded lexical match. Before adopting learned embeddings, evaluate semantic-only candidates against judged cross-platform examples and keep required phrases and exclusions as explicit constraints.
