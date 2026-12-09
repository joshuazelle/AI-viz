# Equal units on the Atlas plot

The plot uses one pixel distance per projection unit at each layer. The distance is chosen from the available width and both models’ full ranges across all 1,500 prompts. Changing the selected prompt, finding, or response opening keeps the scale fixed at that layer.

The original prompt states form a gray background. Teal marks the active group. A filled circle and open diamond identify the original and ablated readings for the selected prompt. Each has a direct label. The second label also gives the recorded pair outcome. The two labels sit outside the line joining the points so they remain separate when the points nearly coincide.

Firefox rendered the plot in isolation with the production prompt dataset and both model measurements. The table gives measured screen pixels per unit. Both axes agreed within 0.000001 pixels in all six checks.

| Browser width | Layer 1 | Layer 18 | Layer 31 |
| --- | ---: | ---: | ---: |
| 1,280 pixels | 494.84 | 70.93 | 15.41 |
| 390 pixels | 127.08 | 26.29 | 7.96 |

Each check found 1,500 clickable dots, distinct endpoint labels inside the chart, and no horizontal page overflow. Screenshots of both sizes were inspected. Changing from #508 to #583 at layer 31 preserved all tick labels and positions. Focusing #583 and pressing Enter invoked its selection handler.
