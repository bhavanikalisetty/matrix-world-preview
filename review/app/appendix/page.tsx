import { Appendix } from "../../components/Slides";

import Link from "next/link";
import { firstTopicHref } from "./topics";

export const metadata = { title: "Appendix | fal Serverless × WMA" };

export default function AppendixPage() {
  return (
    <main className="slide standalone-index">
      <a href="/#appendix">Back to the presentation</a>
      <Appendix standalone />
      <Link rel="next" className="index-next" href={firstTopicHref}>
        Next · Cold starts and recovery
      </Link>
    </main>
  );
}
