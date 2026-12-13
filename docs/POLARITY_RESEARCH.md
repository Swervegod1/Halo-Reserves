# Repository evaluation

Scope covers upstream READMEs, selected releases, linked papers, dataset metadata and communications documentation. Versions below are observed release examples, with no adoption or currency guarantee. A dash means release or rights unverified. No upstream code, datasets, weights or services are included. Code licenses do not establish data rights.

|GitHub source|Function and candidate use|Code / release observed|Compatibility, limitation and decision|
|---|---|---|---|
|[socai-io](https://github.com/socai-io)|Social platform tooling catalog|per project|Discovery only. No account linking|
|[socai](https://github.com/socai-io/socai)|Social research CLI|Apache-2.0 / 0.6.18|Rust process. External platform permissions require separate consent. Exclude|
|[jev-social](https://github.com/socai-io/jev-social)|Local research agent using platform tools|MIT / —|Separate environment only. Session and platform risks preclude integration|
|[SocialAI](https://github.com/flowersteam/social-ai)|Simulated social learning tasks|MIT / no published release seen|Python environment. Adapt variation concept only, no human calibration|
|[UofT](https://github.com/social-ai-uoft)|Research organization|per project|No single deployable API. Review studies separately|
|[social-sciences](https://github.com/topics/social-sciences)|Methods discovery|per listing|Heterogeneous licenses. No imports|
|[social-ai](https://github.com/topics/social-ai)|Agent benchmarks|per listing|Changing catalog. No dependency pin possible|
|[social-intelligence](https://github.com/topics/social-intelligence)|Reasoning tasks|per listing|Benchmark tasks cannot establish human validity|
|[SOTOPIA](https://github.com/sotopia-lab/sotopia)|Multi-agent role play|MIT / 0.1.5|Python, optional Redis in observed release. Future synthetic lab only|
|[AgentSense](https://github.com/ljcleo/agent_sense)|Interactive language-agent benchmark|MIT / —|Use paired cases conceptually. Dataset rights unresolved|
|[Mathur](https://github.com/l-mathur/social-ai)|Social AI reading list|— / —|Bibliography only. Individual papers retain rights|
|[OpenSesame](https://github.com/open-cogsci/OpenSesame)|Experimental design and administration|GPL-3.0 / 4.1.25|Desktop Python. Consider independent offline study, no bundling|
|[LiveKit](https://github.com/livekit/livekit)|WebRTC media server|Apache-2.0 / 1.14.0|Separate Go infrastructure. Requires media deployment and network review|
|[Agents](https://github.com/livekit/agents)|Voice agents and turn detection|Apache-2.0 / 1.9.2|Python worker. Model and plugin terms separate|
|[Agents JS](https://github.com/livekit/agents-js)|Node voice agent framework|Apache-2.0 / 1.12.0|Preferred future worker alongside Node. Requires provider and transport testing|

## Follow-up evidence

[SOTOPIA paper](https://arxiv.org/abs/2310.11667) and [AgentSense paper](https://arxiv.org/abs/2410.19346) study agents. Their evaluation settings motivate synthetic variation, without justifying personal reputation inference. The [dataset card](https://huggingface.co/datasets/cmu-lti/sotopia) displayed a generic CC label. Do not redistribute without specific rights.

[LiveKit Agents documentation](https://docs.livekit.io/agents/) suggests a separate room worker for speech, interruptions and captions. Require short-lived room grants, explicit participant consent, text fallback and no ledger credentials. The [server advisory page](https://github.com/livekit/livekit/security/advisories) showed no published advisories in the retrieved snapshot. This does not clear any release. Vulnerability status for every entry and its transitive graph remains unverified. Before adoption inspect exact lockfiles, model licenses, GHSA and OSV records, then pin and update the SBOM.

The module inventory covers the tested Node runtime and optional Python browser harness only. Node includes third-party notices in its LICENSE. The existing Halo frontend dependency graph, browser binaries and operating system are outside this inventory.
