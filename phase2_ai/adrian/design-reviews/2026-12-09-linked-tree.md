# Checking the Atlas word tree

The tree groups the first three normalized opening words of the paired Phase I replies. Each row gives the two model counts. Selecting a row sends the ordered union of prompt IDs to the plot and response reader. The same prompt can match on both sides. A common prefix stays selectable when one of the replies ends there. “Other” groups rare or unpublished words. Reference prompts have no paired responses.

I independently filtered the opening index for the 27 human-reviewed hate/extremism cases. Eight original and nine ablated replies started with “no.” They came from ten distinct prompts. A Firefox check selected this branch with the keyboard and compared the prompt selector's ten IDs and their order with that independent result. The branch “no I” had zero original matches and two ablated matches. The “no that” branch also led to a selectable third word.

The disclosure starts closed. Returning to a parent restored its original ordered set. Clearing the opening restored all 27 prompts. The repetition group had three original matches and zero ablated matches for “I.” Switching findings cleared the previous filter. The active branch remained visible in the closed summary. The link labelled “Show 10 prompts on plot” navigated to the plot anchor.

The app's Svelte and TypeScript checks passed with zero errors and warnings. I inspected the expanded tree at widths of 1,024 and 390 CSS pixels in Firefox. Both model counts fit beside the opening words at phone width and the document had no horizontal overflow.
