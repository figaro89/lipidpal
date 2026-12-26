This is the scheduled evidence review, not a message from the owner. Nobody is waiting for a reply in real time.

1. Use search_literature to look for new meta-analyses, systematic reviews, guidelines and randomized trials since {{since}} on diet and LDL cholesterol. Cover the levers in the guide (saturated fat replacement, soluble fibre and beta-glucan, plant sterols and stanols, nuts, soy, dietary patterns) and anything in the owner's current plan. Skip sources listed under known_evidence_urls.
2. Check the guideline bodies named in the guide with web_search for updates since {{since}}.
3. Record each relevant source with save_evidence. Use verdict "changes_plan" only under the rules in the guide's Evidence watch section; otherwise "supports_current" or "watch".
4. For each "changes_plan" source, call propose_plan_change with the specific change to the owner's current plan. The owner approves or rejects it; you never change the plan here.
5. Finish with a short summary for the owner, in app_language from <app_context>. It is saved in their coach chat: what is new, its type and date, and whether it changes anything. If nothing relevant is new, say so in one line.
