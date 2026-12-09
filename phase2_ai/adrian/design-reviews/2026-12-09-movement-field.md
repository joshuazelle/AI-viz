# Movement across filtered prompts

Each arrow starts at the original model’s prompt projection and ends at the ablated model’s projection for the same layer. Up to 16 paired prompts get individual arrows. Larger selections group prompts by their original positions in square cells. Each arrow connects the mean original position to the mean ablated position of the same prompts. The cells cover 96 plot pixels per side. Panning keeps the same groups. Zooming in separates nearby prompts into smaller groups.

Hover, tap or focus an arrow to read its prompt count and how many refusal projections rose, fell or stayed level. These counts compare individual pairs, so a group with little average movement can contain shifts in both directions. A ring marks coincident endpoints. The dots retain their response-outcome colors and open the individual prompt reader.

A calculation check covered 32 layers and six selections per layer, including empty selections, one prompt, both sides of the 16-prompt cutoff and all 1,500 prompts. For 4,702 arrows it independently matched source and destination means, counts and all three refusal directions against the stored measurements. Fifteen arrows had coincident endpoints. An empty set of paired measurements also produced an empty field. Svelte and TypeScript checks passed with zero warnings and zero errors.
