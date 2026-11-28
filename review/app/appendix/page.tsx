import { Appendix } from "../../components/Slides";

export const metadata = { title: "Appendix | fal Serverless × WMA" };

export default function AppendixPage() {
  return (
    <main className="slide standalone-index">
      <a href="/#appendix">Back to the presentation</a>
      <Appendix standalone />
    </main>
  );
}
