# Response reader in the plot panel

The reader shows the selected prompt, then the original and ablated replies with their recorded judgments. The layer-specific projection table follows the replies. The token color disclosure contains the measurement controls, source, scale and interpretation. The existing public and local data paths and the rules for showing response words are unchanged.

The two replies stack when the reader is narrow. I checked the production reader for prompt #508 in Firefox at container widths of 310, 430 and 700 pixels. Both smaller widths produced one column, and 700 pixels produced two. All three fit without horizontal overflow. I inspected the 310-pixel screenshot. Both public profiles were visible before the measurement controls. Switching the token direction updated the disclosure, and changing the layer updated the projection table. Type checking reported zero errors and warnings, and the production build passed.
