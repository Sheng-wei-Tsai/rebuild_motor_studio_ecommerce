/**
 * Every picture of the scene, imported so that its address changes with its content. A browser that kept last month's
 * picture under the same name would lay an old bench under the new one.
 */
import closedTall from "../../../public/chest/closed-tall.webp";
import closedWide from "../../../public/chest/closed-wide.webp";
import maintenanceTall from "../../../public/chest/open-maintenance-tall.webp";
import maintenanceWide from "../../../public/chest/open-maintenance-wide.webp";
import repairTall from "../../../public/chest/open-repair-tall.webp";
import repairWide from "../../../public/chest/open-repair-wide.webp";
import emissionTestTall from "../../../public/chest/open-emission-test-tall.webp";
import emissionTestWide from "../../../public/chest/open-emission-test-wide.webp";
import roadsideTall from "../../../public/chest/open-roadside-tall.webp";
import roadsideWide from "../../../public/chest/open-roadside-wide.webp";
import vespaSpecialistTall from "../../../public/chest/open-vespa-specialist-tall.webp";
import vespaSpecialistWide from "../../../public/chest/open-vespa-specialist-wide.webp";
import twoStrokeOverhaulTall from "../../../public/chest/open-two-stroke-overhaul-tall.webp";
import twoStrokeOverhaulWide from "../../../public/chest/open-two-stroke-overhaul-wide.webp";
import errandsTall from "../../../public/chest/open-errands-tall.webp";
import errandsWide from "../../../public/chest/open-errands-wide.webp";

export const closed = { wide: closedWide, tall: closedTall };
export const opened = {
  maintenance: { wide: maintenanceWide, tall: maintenanceTall },
  repair: { wide: repairWide, tall: repairTall },
  "emission-test": { wide: emissionTestWide, tall: emissionTestTall },
  roadside: { wide: roadsideWide, tall: roadsideTall },
  "vespa-specialist": { wide: vespaSpecialistWide, tall: vespaSpecialistTall },
  "two-stroke-overhaul": { wide: twoStrokeOverhaulWide, tall: twoStrokeOverhaulTall },
  errands: { wide: errandsWide, tall: errandsTall },
};
