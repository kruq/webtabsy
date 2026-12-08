import { DueMeasurement } from "./Measurement";
import OverdueDose from "./OverdueDoses";

/** Jedna godzina na zakładce Status: zaległe dawki i zaplanowane na nią pomiary. */
export default class OverdueDoseGroup {
    date: Date;
    doses: OverdueDose[];
    measurements: DueMeasurement[];

    constructor(group: { time: Date, doses: OverdueDose[] | null, measurements?: DueMeasurement[] }) {
        this.date = group.time;
        this.doses = group.doses ?? new Array<OverdueDose>();
        this.measurements = group.measurements ?? [];
    }
}
