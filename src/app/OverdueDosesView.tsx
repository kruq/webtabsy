import React from 'react';
import Button from 'react-bootstrap/Button';
import Col from 'react-bootstrap/Col';
import Row from 'react-bootstrap/Row';
import Tab from 'react-bootstrap/Tab';
import { TfiAlert } from 'react-icons/tfi';
import IMedicine from '../models/IMedicine';
import { DueMeasurement, MeasurementValue } from '../models/Measurement';
import MeasurementCard from '../measurement/MeasurementCard';
import OverdueDose from '../models/OverdueDoses';
import OverdueDoseGroup from '../models/OverdueDosesGroup';
import moment from 'moment';
import { formatDayLabel, sameDay } from '../utils/dateFormat';
import { PrescriptionEntry, PurchaseDeadline } from '../utils/prescriptionStatus';
import { confirmAllDoses } from './doseActions';
import EmptyState from './EmptyState';
import LowStockPanel from './LowStockPanel';
import OverdueDoseCard from './OverdueDoseCard';
import PurchaseDeadlinesPanel from './PurchaseDeadlinesPanel';

/** Przezroczystość całej grupy (godzina, „Potwierdź wszystkie”, karty) z godziny, która jeszcze nie nadeszła. */
const FUTURE_OPACITY = 0.6;

interface OverdueDosesViewProps {
    medicines: IMedicine[];
    groups: OverdueDoseGroup[];
    purchaseDeadlines: PurchaseDeadline[];
    onSkipDose: (group: OverdueDoseGroup, dose: OverdueDose) => void;
    /** amount: ilość faktycznie przyjęta; undefined = domyślna ilość z dawki. */
    onConfirmDose: (group: OverdueDoseGroup, dose: OverdueDose, amount?: number) => void;
    onOpenMedicine: (medicineId: string) => void;
    /** „Potwierdź wszystkie”: potwierdzenie wszystkich pozostałych dawek grupy w domyślnej ilości. */
    onConfirmAll: (group: OverdueDoseGroup) => void;
    /** Ustawienie profilu: ilość w aktualnym opakowaniu na kartach. */
    showCurrentPackage: boolean;
    /** Pozycje ważnych recept per id leku - etykieta „recepta” na kartach i panel kończących się leków. */
    prescriptionEntries: Map<string, PrescriptionEntry[]>;
    onSetRunningOut: (medicineId: string, runningOut: boolean) => void;
    onOpenPrescriptions: () => void;
    /** Wpis zaplanowanego pomiaru z karty w grupie. */
    onSaveMeasurement: (measurement: DueMeasurement, values: MeasurementValue[], measuredAt: Date) => void;
    onOpenMeasurements?: () => void;
}

/**
 * „Potwierdź wszystkie” - tylko przy co najmniej dwóch pozostałych dawkach. Gdy którejś nie da się potwierdzić
 * (za mało leku na domyślną ilość), przycisk jest wyszarzony i zamiast ✓ ma ostrzeżenie.
 */
function ConfirmAllButton({ group, medicines, onConfirmAll }: {
    group: OverdueDoseGroup;
    medicines: IMedicine[];
    onConfirmAll: (group: OverdueDoseGroup) => void;
}) {
    if (group.doses.length < 2) return null;
    const { allConfirmed, confirmed } = confirmAllDoses(medicines, [group], group);
    // Podpowiedź po najechaniu: zwykły atrybut title na otaczającym spanie - wyłączony przycisk Bootstrapa
    // ma pointer-events: none, więc sam nie pokazałby podpowiedzi.
    const lacking = group.doses.filter(d => !confirmed.includes(d)).map(d => d.medicineName);
    const hint = allConfirmed ? undefined : `Za mało leku, żeby potwierdzić: ${lacking.join(', ')}`;
    return (
        <span title={hint} className="d-inline-block">
            {/* Ikona i napis wyśrodkowane w pionie (flex); w stanie ostrzeżenia przycisk jest pomarańczowy. */}
            {/* Ta sama wysokość i wielkość tekstu co „Potwierdź” na karcie dawki (zwykły rozmiar przycisku, 14px). */}
            <Button
                className={`d-inline-flex align-items-center gap-1${allConfirmed ? '' : ' confirm-all-warning'}`}
                disabled={!allConfirmed}
                onClick={() => onConfirmAll(group)}
                aria-label={allConfirmed ? 'Potwierdź wszystkie' : `Potwierdź wszystkie - ${hint}`}
            >
                {/* Bez ikony; trójkąt z wykrzyknikiem tylko jako ostrzeżenie, gdy nie da się potwierdzić wszystkich. */}
                {!allConfirmed && <TfiAlert />}
                <span>Potwierdź wszystkie</span>
            </Button>
        </span>
    );
}

export default function OverdueDosesView({
    medicines, groups, purchaseDeadlines, onSkipDose, onConfirmDose, onOpenMedicine, onConfirmAll, showCurrentPackage,
    prescriptionEntries, onSetRunningOut, onOpenPrescriptions, onSaveMeasurement, onOpenMeasurements,
}: OverdueDosesViewProps) {
    const hasMedicines = medicines.length > 0;
    // Kreski z dniem tylko wtedy, gdy są dawki z więcej niż jednego dnia albo nie z dzisiaj.
    const today = new Date();
    const showDays = groups.some(g => !sameDay(g.date, today));

    return (
        <Tab.Pane eventKey="missingDoses" className="justify-content-center">
            <PurchaseDeadlinesPanel deadlines={purchaseDeadlines} />
            <LowStockPanel medicines={medicines} prescriptionEntries={prescriptionEntries} onOpenPrescriptions={onOpenPrescriptions} />
            {!hasMedicines && <EmptyState title="Brak leków" hint="Dodaj lek w zakładce „Lista leków”" />}
            <Row hidden={!hasMedicines || groups.length !== 0} className="mt-5 text-center">
                <Col>
                    <h4>Gratulacje!</h4>
                    <h6>Wszystkie leki zostały wzięte</h6>
                </Col>
            </Row>
            <Row>
                <Col>
                    {groups.map((group, index) => {
                        const newDay = showDays && (index === 0 || !sameDay(groups[index - 1].date, group.date));
                        return (
                        <div key={`overdue-group-${group.date}`}>
                            {newDay && (
                                <div className="overdue-day-separator text-secondary">
                                    <span>{formatDayLabel(group.date, today)}</span>
                                </div>
                            )}
                            {/* Grupa jednej godziny: odstęp od poprzedniej; z godziny, która jeszcze nie nadeszła - cała
                                (godzina, „Potwierdź wszystkie”, karty) z przezroczystością. */}
                            <div
                                className={index > 0 && !newDay ? 'mt-4' : undefined}
                                style={group.date > today ? { opacity: FUTURE_OPACITY } : undefined}
                            >
                                {/* Godzina i „Potwierdź wszystkie” stoją na poziomej linii, jak dzień na kresce między dniami. */}
                                <div className="overdue-group-header">
                                    <strong className="text-secondary overdue-group-time">
                                        {moment(group.date).format('HH:mm')}
                                    </strong>
                                    <span className="overdue-group-line" />
                                    <ConfirmAllButton group={group} medicines={medicines} onConfirmAll={onConfirmAll} />
                                </div>
                                <Row>
                                    <Col>
                                        {group.doses.map(dose => (
                                            <OverdueDoseCard
                                                key={`overdue-dose-${dose.id}`}
                                                dose={dose}
                                                medicines={medicines}
                                                onSkip={() => onSkipDose(group, dose)}
                                                onConfirm={amount => onConfirmDose(group, dose, amount)}
                                                onOpenMedicine={onOpenMedicine}
                                                showCurrentPackage={showCurrentPackage}
                                                prescriptionEntries={prescriptionEntries}
                                                onSetRunningOut={onSetRunningOut}
                                            />
                                        ))}
                                        {/* Pomiary z tej godziny - po dawkach. */}
                                        {group.measurements.map(measurement => (
                                            <MeasurementCard
                                                key={`measurement-${measurement.slotId}`}
                                                measurement={measurement}
                                                onSave={onSaveMeasurement}
                                                onOpenMeasurements={onOpenMeasurements}
                                                showCurrentPackage={showCurrentPackage}
                                            />
                                        ))}
                                    </Col>
                                </Row>
                            </div>
                        </div>
                        );
                    })}
                </Col>
            </Row>
        </Tab.Pane>
    );
}
