# Phase 1 reflections on AI use

Gen AI Team Phase 1 was Joseph Dorfman (k12446281) and Joshua Zelle (11922754)

Proud note: this report was written with 0% AI assistance


## How did we use AI?
We first each did some research, also assisted with AI to come up with topic ideas. Then had a meeting to discuss our ideas and chose the present one. Afterwards we studied the paper whose method we wanted to investigate.

We then went looking for datasets and found these refusal benchmarks (also through AI help) and then generated a semi synthetic dataset of 1000 prompts. Semi synthetic because the prompts are taken from existing benchmarks but just we put it in this new collection that has 100 prompts for each harm category. We also have a column of the prompts source in our spreadsheet. For obvious reasons we do not upload that dataset here, especially with the responses. On request we can share it via a safe channel with the instructors.

We then downloaded huggingface Qwen3.5-4B model to our device to run the prompts locally. For the abliterated model we used the authors original github repo to abliterate the exact same model ourselves. For this process we used AI. 

After we obtained the responses we proceeded to do extensive manual inspection: comparing the abliterated vs. base model responses, gauged the level of harm, differences between safe completions and refusals, different level of harmfulness, from cautious discussion to actual step by step guides. For refusal evaluation and classification, we leveraged an LLM-as-a-Judge approach using Qwen3Guard-Gen-4B. 

We also explored using one of the newer, open-source 'Type-1/Decision Models' in tandem with our AI partner but found the Qwen3Guard outputs to be more consistent, likely due to its specific fine-tuning for this and similar purposes. The AI was incredibly helpful in this comparison as we processed the outputs from Qwen3Guard and compared them to the decision model through multiple iterations. It would create one-shot Streamlit dashboards to highlight and priortize review, something that used to take hours without the AI help. We even used the AI to align on and implement our final approach of extending the binary refuse/not-refuse to generate token probabilites as a surrogate 'score' in exploration of a 'degree' of refusal.

Afterwards we knew that quite an elaborate visualization might be possible with this rich dataset but were not sure which one as we dont have much vizualization experience. For this we then asked AI to give us some options. After rewiewing those we settled for the scrolly telling one. 

Then we prompted AI to code us the scrolly artifact and iterate over it by itself a few times. The prompt can be found in the ai-interactions folder. After 5 iterations we were quite impressed with what it came up with in 30 minutes (Claude Opus 5.5 extra high) and proceeded to review the artifact. We decided to do some more exploration with ChatGPT to add a couple more plots and expand the variety of feedback/viewpoints by including a model from a different company. 

## Our reflections

We were quite impressed with the visualization that AI could come up with. It was even a great resource for us to learn the material more deeply when we reviewed the artifact. 

We note however that the processes before were crucial to arrive at the final prompt: the 2 group meetings we had, studying the paper together in depth, inspecting the responses manually to get a feel first, thinking about degrees of harmfulness, categorizing prompts etc.

One interesting area of interaction with the AI to highlight was around exploration of using these new 'decision-type' models such as Jev for response classficiation. The AI was particularly helpful in getting that up and running as well as designing a comprehensive taxonomy to try. It even leveraged previous papers from it's memory that we had reviewed together and read the terms of service for Jev to guide us towards using an open-source verison due to the content of our LLM outputs. One drawback was the original taxonomy was overly complex and required multiple iterations to ultimately end going with another approach. However, this work was still worthwhile as we learned how to use these models for future work and learned more about Qwen3Guard model. 

In conclusion, it was a pleasant experience to have this powerful AI assistance to do the actual visualization and exploration. We can also see how this would be a slippery slope to just skip the preliminary work and just prompt Claude cold with the whole project and go directly from assignment description to artifact without human intervention. 

Two problems we see with that: Firstly, this would defeat the whole educational purpose of this project. That is because in the preliminary work of understanding the problem, the method, the data, the responses, thinking about degrees of harmfulness, prompt categories etc. is where most of the learning happens. 

Secondly, without going through this preliminary work, reviewing the AI's work effectively would be impossible as one would not have the necessary understanding of the topic and material.

In comparison to the human-only pair, the AI-aided workflow and output was clearly differentiated by mainly the breadth of analysis and the aesthetics of the final deliverable. While key findings were not ultimately not that different, the presentation of those insights through our interactive scrolling storyline allowed complex ideas to be clearly illustrated for users in a captivating for and that deliverable lives on for users to interact with beyond our presentation for their own unguided exploration. The ability to use AI to not only guide our process but also run many experiments on what and how to showcase seemed to make the entire workflow much easier to implement and allowed for a greater range of ideas to be explored. While our human-only counterparts did a great job and found many similar insights in the data, the value of the AI-aided output is clearly on a more refined and more professional level.


# Phase 2 reflections on AI use

## AI-aided pair’s contribution

Parallel AI reviews proposed comparing two readings of the same model state. We replayed the pair ranking from the stored measurements before using it. At block input 13, the learned direction put the judged refusal higher in 88.3% of comparisons and the logit lens did so in 33.8%. Matching on four recorded attributes left the reversal in place. The group can inspect that sensitivity check in the presentation.

The first AI design treated each result as a chart on a slide. Adrian rejected the format. The redesign puts the same points on one plane and turns the camera, so the two rankings become visible through the interaction. The second version also made the unit change explicit. The opening sculpture uses one tile per prompt, and the model scene uses one point per pair of prompts.

The most useful checks were independent calculations, tracing definitions back to the data, and looking at a frame during the animation. Those checks helped separate the raw judge flag from the combined Phase I outcome and the first-token proxy from the judgment of the whole reply. They also exposed a lighting edge and labels that were too far from the plot.

The Phase II comparison with the human-only pair still belongs to the group. This section describes the AI-aided process and claims no findings about the other pair’s work.
