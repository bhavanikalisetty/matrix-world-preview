type Topic = { title: string; slide: string; file?: string };

export const topics: Record<string, Topic> = {
  "cold-starts": { title: "Cold starts and recovery", slide: "readiness" },
  "warm-starts": { title: "Ten pairs of warm starts", slide: "browser-trial" },
  "serving-cost": {
    title: "Serving costs and traffic simulation",
    file: "briefs/cohort-cost.md",
    slide: "economics",
  },
  "scene-quality": {
    title: "Moonlit lake with the camera still",
    slide: "follow-ups",
  },
  market: {
    title: "Market comparison",
    file: "briefs/market-position.md",
    slide: "market",
  },
  "session-trace": {
    title: "Session recovery and support traces",
    file: "briefs/session-trace.md",
    slide: "readiness",
  },
  "model-benchmark": {
    title: "Benchmark a model release",
    file: "briefs/model-benchmark.md",
    slide: "browser-trial",
  },
  "release-checks": {
    title: "Browser quick-start fixes",
    file: "briefs/release-checks.md",
    slide: "follow-ups",
  },
  "partner-launch": {
    title: "Partner demos and startup credits",
    file: "briefs/partner-launch.md",
    slide: "follow-ups",
  },
  "replay-to-training": {
    title: "From session logs to evals and RL",
    file: "briefs/replay-to-training.md",
    slide: "follow-ups",
  },
  implementation: {
    title: "Recommendations and rollout criteria",
    file: "agents.md",
    slide: "appendix",
  },
  evidence: {
    title: "Test methods and source data",
    file: "evidence.md",
    slide: "appendix",
  },
};

export const topicOrder = Object.keys(topics);
export const firstTopicHref = "/appendix/" + topicOrder[0] + "/";
