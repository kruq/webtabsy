import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import Button from 'react-bootstrap/Button';
import ButtonGroup from 'react-bootstrap/ButtonGroup';
import Card from 'react-bootstrap/Card';
import { useMeasurementDefinitions } from '../app/MeasurementDefinitionsContext';
import { DueMeasurement, MeasurementValue } from '../models/Measurement';
import { valueNamesHint } from '../utils/measurements';
import MeasurementEntryDialog from './MeasurementEntryDialog';

interface MeasurementCardProps {
    measurement: DueMeasurement;
    onSave: (measurement: DueMeasurement, values: MeasurementValue[], measuredAt: Date) => void;
    /** Kliknięcie nazwy - przejście do zakładki Pomiary. */
    onOpenMeasurements?: () => void;
    /** Jak w karcie dawki: od tego ustawienia zależy szerokość pól z ilością, a więc i „Potwierdź”. */
    showCurrentPackage?: boolean;
}

/**
 * Zaplanowany pomiar na zakładce Status, w stylu karty dawki (OverdueDoseCard, te same klasy), ale w jednym wierszu:
 * nazwa i po prawej „Dodaj pomiar” (na telefonie „Pomiar”) w miejscu i szerokości „Potwierdź” - otwiera okno wpisu.
 * Bez „Pomiń” - niewpisany pomiar API przenosi na następny dzień.
 */
export default function MeasurementCard({ measurement, onSave, onOpenMeasurements, showCurrentPackage = true }: MeasurementCardProps) {
    const { definitionById } = useMeasurementDefinitions();
    const [open, setOpen] = useState(false);
    const definition = definitionById(measurement.definitionId);
    if (!definition) return null;

    const handleSubmit = (values: MeasurementValue[], measuredAt: Date) => {
        setOpen(false);
        onSave(measurement, values, measuredAt);
    };

    return (
        <Card className="my-2 overdue-dose-card measurement-card">
            <div className="d-flex">
                {/* Odstępy na elemencie wewnątrz: przy flex-basis 0 padding liczyłby się do szerokości i zwężał przycisk. */}
                <div className={`d-flex overdue-dose-name measurement-card-name${showCurrentPackage ? '' : ' measurement-card-name-summary'}`} title={valueNamesHint(definition)}>
                    <div className="d-flex align-items-center py-1 px-3 text-truncate">
                        {onOpenMeasurements ? (
                            <Button
                                variant="link"
                                className="p-0 fw-bold text-start align-baseline"
                                title="Pokaż pomiar na zakładce Pomiary"
                                onClick={onOpenMeasurements}
                            >
                                {definition.name}
                            </Button>
                        ) : (
                            <strong>{definition.name}</strong>
                        )}
                    </div>
                </div>
                <ButtonGroup className="overdue-dose-confirm">
                    <Button className="overdue-dose-confirm-main" disabled={measurement.disabled} onClick={() => setOpen(true)}>
                        <span className="d-none d-md-inline">Dodaj pomiar</span>
                        <span className="d-md-none">Pomiar</span>
                    </Button>
                </ButtonGroup>
            </div>
            {/* Okno poza grupą - grupa z przyszłej godziny jest półprzezroczysta, okno nie może jej dziedziczyć. */}
            {createPortal(
                <MeasurementEntryDialog
                    definition={open ? definition : undefined}
                    idPrefix={`measurement-${measurement.slotId}`}
                    onSubmit={handleSubmit}
                    onCancel={() => setOpen(false)}
                />,
                document.body,
            )}
        </Card>
    );
}
