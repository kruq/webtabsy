import React, { useEffect, useState } from 'react';
import '../Medicine.css';
import Button from 'react-bootstrap/Button';
import Card from 'react-bootstrap/Card';
import Col from 'react-bootstrap/Col';
import Collapse from 'react-bootstrap/Collapse';
import FormCheck from 'react-bootstrap/FormCheck';
import Row from 'react-bootstrap/Row';
import { v4 as Uuid } from 'uuid';
import { LOW_STOCK_THRESHOLD } from '../constants';
import { buildUnscheduledDoseLogEntry, staleDoses, withSavedDose, withStaleDosesReset } from '../app/doseActions';
import Dose from '../models/Dose';
import IMedicine from '../models/IMedicine';
import IPurchase from '../models/IPurchase';
import { tryAddDoseLogEntry } from '../services/doseLog.service';
import { getDateText, getDaysText } from '../text.helpers';
import { formatDate } from '../utils/dateFormat';
import { formatAmountForDisplay, subtractAmount } from '../utils/fraction';
import { countAmountInCurrentPackage, forecastStock, StockForecast } from '../utils/medicineMath';
import { medicineCardElementId } from '../utils/scrollToMedicine';
import DoseDialog from './DoseDialog';
import DoseList from './DoseList';
import MedicineDialog, { MedicineProperties } from './MedicineDialog';
import PurchaseDialog, { NewPurchase } from './PurchaseDialog';
import PurchaseList from './PurchaseList';
import TakeDoseDialog from './TakeDoseDialog';
import { useUnits } from '../app/UnitsContext';
import { amountLabel, amountWithUnit, capitalize } from '../utils/units';
import { newPurchase as newPurchaseRecord } from '../utils/purchases';

export interface IMedicineProps extends IMedicine {
    idOfMedicineDetails: string;
    medicineClick: (medicineId: string) => void;
    updateMedicine: (id: string, params: Partial<IMedicine>) => Promise<void>;
    deleteMedicine: (id: string) => Promise<void>;
    /** Tabletki, które można jeszcze wykupić z ważnych recept. */
    tabletsOnPrescriptions: number;
    /** Wszystkie leki - zmiana nazwy na nazwę innego leku jest blokowana, a podobne nazwy podpowiadane. */
    allMedicines: IMedicine[];
}


const newDoseTemplate = (): Dose => ({
    id: Uuid(),
    time: '',
    amount: 1,
    numberOfDays: 1,
    nextDoseDate: new Date(),
    endDate: null,
});

/** Dni, poniżej których zamiast daty pokazujemy opis dnia ("jutro", "środa"). */
const DESCRIPTIVE_DAYS = 7;

/**
 * Dwie komórki siatki: data i liczba dni (na czerwono, gdy zostaje mniej niż LOW_STOCK_THRESHOLD dni).
 * Gdy zapas starcza na cały plan dawkowania (wszystkie dawki mają datę końca), zamiast dni: "cały plan".
 * Bez prognozy - dwie puste komórki, żeby siatka się nie przesunęła.
 */
function ForecastCells({ forecast, descriptive }: { forecast: StockForecast | undefined; descriptive: boolean }) {
    if (!forecast) return <><small /><small /></>;
    const date = descriptive && forecast.days < DESCRIPTIVE_DAYS ? getDateText(forecast.lastDay) : formatDate(forecast.lastDay);
    const className = !forecast.coversWholePlan && forecast.days < LOW_STOCK_THRESHOLD ? 'text-danger' : '';
    return (
        <>
            <small className={`text-end ${className}`}>{date}</small>
            <small className={`text-end ${className}`}>{forecast.coversWholePlan ? 'cały plan' : getDaysText(forecast.days)}</small>
        </>
    );
}

export default function MedicineCard(props: IMedicineProps) {
    const isOpen = props.id === props.idOfMedicineDetails;
    /** Tylko przypomnienie: bez ilości, zapasu, jednostki i prognozy. */
    const ignoreQuantity = Boolean(props.ignoreQuantity);
    const lastPurchase: IPurchase | undefined = props.purchases?.[props.purchases.length - 1];

    const [count, setCount] = useState<number | undefined>(props.count);
    const unit = useUnits().unitById(props.unitId);
    const [medicineDialogOpen, setMedicineDialogOpen] = useState(false);

    const [doseDialogOpen, setDoseDialogOpen] = useState(false);
    const [doseUnderEdit, setDoseUnderEdit] = useState<Dose>(newDoseTemplate());
    const [purchaseDialogOpen, setPurchaseDialogOpen] = useState(false);
    const [takeDoseDialogOpen, setTakeDoseDialogOpen] = useState(false);
    const [purchasesExpanded, setPurchasesExpanded] = useState(false);

    useEffect(() => { setCount(props.count); }, [props.count]);

    const handleVisibilityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        props.updateMedicine(props.id, { isVisible: e.target.checked });
    };

    const openMedicineDialog = () => {
        setDoseDialogOpen(false);
        setPurchaseDialogOpen(false);
        setTakeDoseDialogOpen(false);
        setMedicineDialogOpen(true);
    };

    const handleSaveProperties = async (properties: MedicineProperties) => {
        await props.updateMedicine(props.id, properties);
        setMedicineDialogOpen(false);
    };

    const handleRemoveMedicine = () => {
        if (window.confirm('Czy chcesz usunąć lek?')) {
            props.deleteMedicine(props.id);
        }
    };

    const openDoseDialogForNew = () => {
        setMedicineDialogOpen(false);
        setDoseUnderEdit(newDoseTemplate());
        setPurchaseDialogOpen(false);
        setTakeDoseDialogOpen(false);
        setDoseDialogOpen(true);
    };

    const openDoseDialogForEdit = (dose: Dose) => {
        setDoseUnderEdit(dose);
        setMedicineDialogOpen(false);
        setPurchaseDialogOpen(false);
        setTakeDoseDialogOpen(false);
        setDoseDialogOpen(true);
    };

    const handleSaveDose = async (dose: Dose) => {
        await props.updateMedicine(props.id, { doses: withSavedDose(props.doses, dose) });
        setDoseDialogOpen(false);
    };

    const handleRemoveDose = async (dose: Dose) => {
        if (!window.confirm('Czy chcesz usunąć dawkę?')) return;
        const doses = props.doses.filter(d => d !== dose);
        await props.updateMedicine(props.id, { doses });
    };

    const handleAddPurchase = async (purchase: NewPurchase) => {
        let newDoses = props.doses;
        // Pytamy tylko, gdy są dawki zaległe o więcej niż swój odstęp; reset dotyczy tylko nich.
        if (staleDoses(props.doses).length > 0 && window.confirm('Czy chcesz zresetować następny dzień dawkowania?')) {
            newDoses = withStaleDosesReset(props.doses);
        }
        // Jeden wpis na zakup, z liczbą opakowań, ceną opakowania i ceną wszystkich.
        const packages = purchase.numberOfPackages ?? 0;
        const packageSize = purchase.numberOfTabletsInPackage as number;
        const newPurchases: IPurchase[] = [
            ...(props.purchases ?? []),
            newPurchaseRecord(Uuid(), new Date(), packages, packageSize, purchase.pricePerPackage || undefined),
        ];
        const newCount = (count ?? 0) + (ignoreQuantity ? 0 : packages * packageSize);
        setCount(newCount);
        // Zakup zdejmuje ręczne „Kończy się”.
        await props.updateMedicine(props.id, { purchases: newPurchases, count: newCount, doses: newDoses, runningOut: false });
        setPurchaseDialogOpen(false);
    };

    const handleRemovePurchase = async (purchase: IPurchase) => {
        if (!window.confirm('Czy chcesz usunąć dawkę?')) return;
        if (!ignoreQuantity) alert(`Usunięcie zakupu nie modyfikuje ${amountLabel(unit).replace('Ilość', 'ilości')}. Trzeba zrobić to ręcznie.`);
        const purchases = props.purchases.filter(p => p !== purchase);
        await props.updateMedicine(props.id, { purchases });
    };

    const openTakeDoseDialog = () => {
        setMedicineDialogOpen(false);
        setDoseDialogOpen(false);
        setPurchaseDialogOpen(false);
        setTakeDoseDialogOpen(true);
    };

    const handleTakeDose = async (amount: number) => {
        if (!count) return;
        const newValue = subtractAmount(count, amount);
        setCount(newValue);
        setTakeDoseDialogOpen(false);
        const takenAt = new Date();
        await props.updateMedicine(props.id, { count: newValue });
        await tryAddDoseLogEntry(buildUnscheduledDoseLogEntry(props, amount, takenAt));
    };

    const forecast = forecastStock(props);
    // Ta sama symulacja, tylko z zapasem powiększonym o tabletki, które można jeszcze wykupić z recept.
    const forecastWithPrescriptions = props.tabletsOnPrescriptions > 0
        ? forecastStock({ ...props, count: props.count + props.tabletsOnPrescriptions })
        : undefined;

    /**
     * Kliknięcie w dowolne miejsce karty zwija/rozwija ją - z wyjątkiem elementów interaktywnych
     * i rozwiniętej części z ustawieniami (oznaczonej data-no-toggle), żeby edycja nie zwijała karty.
     */
    const handleCardClick = (e: React.MouseEvent<HTMLElement>) => {
        const target = e.target as HTMLElement;
        if (target.closest('button, a, input, select, textarea, label, dialog, [data-no-toggle]')) return;
        props.medicineClick(props.id);
    };
    const tabsInPackage = countAmountInCurrentPackage(props);

    return (
        <Card id={medicineCardElementId(props.id)} className="my-2 medicine-card" onClick={handleCardClick}>
            <Card.Body>
                <Row className="align-items-center">
                    <Col>
                        <h6 className="mb-0">{props.name}</h6>
                    </Col>
                    {!ignoreQuantity && (
                        <Col xs="auto">
                            <Button variant="link" size="sm" onClick={openTakeDoseDialog} aria-label="Take a dose">Weź lek</Button>
                        </Col>
                    )}
                </Row>
                {/* Dwie grupy: tylko posiadane tabletki oraz posiadane razem z tymi do wykupienia z ważnych recept. */}
                {/* Cały wiersz w kolorze akcentu; czerwony nadpisuje go tylko jako ostrzeżenie. */}
                {!ignoreQuantity && <div className="medicine-stock text-accent">
                    <small>Posiadane</small>
                    <small>
                        {tabsInPackage !== undefined && (
                            <span title={`${capitalize(unit.nominativePlural)} w aktualnym opakowaniu`}>({formatAmountForDisplay(tabsInPackage)}) </span>
                        )}
                        <span className={props.count < LOW_STOCK_THRESHOLD ? 'text-danger' : ''}>
                            {amountWithUnit(props.count, unit)}
                        </span>
                    </small>
                    <ForecastCells forecast={forecast} descriptive />
                    {props.tabletsOnPrescriptions > 0 && (
                        <>
                            <small>Z receptami</small>
                            <small>{amountWithUnit(props.count + props.tabletsOnPrescriptions, unit)}</small>
                            <ForecastCells forecast={forecastWithPrescriptions} descriptive={false} />
                        </>
                    )}
                </div>}

                <TakeDoseDialog
                    visible={takeDoseDialogOpen}
                    medicineName={props.name}
                    maxAmount={count ?? 0}
                    unit={unit}
                    onSubmit={handleTakeDose}
                    onCancel={() => setTakeDoseDialogOpen(false)}
                />

                {isOpen && (
                    <div data-no-toggle className="medicine-card-details">
                        {/* Właściwości leku edytowane w oknie i zapisywane razem po „Zapisz”. */}
                        <Row className="mt-3 mb-1">
                            <Col className="text-accent" xs="auto">Ustawienia</Col>
                            <Col className="text-end">
                                <Button onClick={openMedicineDialog} variant="link">Edytuj</Button>
                            </Col>
                        </Row>

                        <MedicineDialog
                            visible={medicineDialogOpen}
                            medicine={props}
                            allMedicines={props.allMedicines}
                            onSave={handleSaveProperties}
                            onCancel={() => setMedicineDialogOpen(false)}
                        />

                        <Row className="mt-4">
                            <Col className="text-accent" xs="auto">Dawkowanie</Col>
                            <Col className="text-end">
                                <Button onClick={openDoseDialogForNew} variant="link">Dodaj</Button>
                            </Col>
                        </Row>

                        <DoseDialog
                            unit={unit}
                            withoutQuantity={ignoreQuantity}
                            visible={doseDialogOpen}
                            initialDose={doseUnderEdit}
                            isEdit={Boolean(props.doses.find(d => d.id === doseUnderEdit.id))}
                            onSave={handleSaveDose}
                            onCancel={() => setDoseDialogOpen(false)}
                        />

                        <Row>
                            <Col>
                                <DoseList
                                    unit={unit}
                                    withoutQuantity={ignoreQuantity}
                                    doses={props.doses ?? []}
                                    onEdit={openDoseDialogForEdit}
                                    onRemove={handleRemoveDose}
                                />
                            </Col>
                        </Row>

                        <Row className="mt-4">
                            <Col
                                className="text-primary"
                                xs="auto"
                                onClick={() => setPurchasesExpanded(!purchasesExpanded)}
                                style={{ cursor: 'pointer' }}
                            >
                                Historia zakupów {purchasesExpanded ? '▲' : '▼'}
                            </Col>
                            <Col className="text-end">
                                <Button
                                    onClick={() => { setPurchaseDialogOpen(true); setDoseDialogOpen(false); setMedicineDialogOpen(false); }}
                                    variant="link"
                                >
                                    Dodaj
                                </Button>
                            </Col>
                        </Row>

                        <PurchaseDialog
                            unit={unit}
                            withoutQuantity={ignoreQuantity}
                            visible={purchaseDialogOpen}
                            lastPurchase={lastPurchase}
                            onSubmit={handleAddPurchase}
                            onCancel={() => setPurchaseDialogOpen(false)}
                        />

                        <Collapse in={purchasesExpanded}>
                            <div>
                                <PurchaseList purchases={props.purchases ?? []} onRemove={handleRemovePurchase} unit={unit} withoutQuantity={ignoreQuantity} />
                            </div>
                        </Collapse>
                    </div>
                )}
            </Card.Body>
            {isOpen && (
                <Card.Footer data-no-toggle className="medicine-card-details">
                    <Row>
                        <Col></Col>
                        <Col xs="auto">
                            <FormCheck
                                type="switch"
                                id={`medicine-visibility-${props.id}`}
                                label="Widoczny"
                                checked={props.isVisible}
                                onChange={handleVisibilityChange}
                            />
                        </Col>
                        <Col xs="auto">
                            <Button onClick={handleRemoveMedicine} variant="outline-danger" size="sm">Usuń lek</Button>
                        </Col>
                    </Row>
                </Card.Footer>
            )}
        </Card>
    );
}
