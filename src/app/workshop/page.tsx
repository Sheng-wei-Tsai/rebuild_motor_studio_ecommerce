import { WorkshopBoard } from "@/components/WorkshopBoard";
import { requireDemo } from "@/lib/demo-gate";
export default async function Workshop() {
  await requireDemo();
  return (
    <div className="hub container">
      <div className="stamp">LIVE WORKSHOP　/　模擬現場</div>
      <h1>維修現場</h1>
      <p>每 5 秒更新模擬工位。預估時間為進場前的等候時間，未包含維修工時。</p>
      <WorkshopBoard />
    </div>
  );
}
