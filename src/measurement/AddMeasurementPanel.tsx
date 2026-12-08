import React, { useState } from 'react';
import Button from 'react-bootstrap/Button';
import Col from 'react-bootstrap/Col';
import Modal from 'react-bootstrap/Modal';
import Row from 'react-bootstrap/Row';
import { useMeasurementDefinitions } from '../app/MeasurementDefinitionsContext';
import { MeasurementDefinition, MeasurementValue } from '../models/Measurement';
import MeasurementEntryDialog from './MeasurementEntryDialog';

interface AddMeasurementPanelProps {
    onSave: (definition: MeasurementDefinition, values: MeasurementValue[], measuredAt: Date) => Promise<void> | void;
}

/**
 * Przycisk „Inny pomiar” obok „Potwierdź lek doraźny”: lista zdefiniowanych pomiarów, po wyborze okno wpisu.
 * Bez żadnej definicji pomiaru przycisku nie ma.
 */
export default function AddMeasurementPanel({ onSave }: AddMeasurementPanelProps) {
    const { definitions } = useMeasurementDefinitions();
    const [listOpen, setListOpen] = useState(false);
    const [chosen, setChosen] = useState<MeasurementDefinition | undefined>(undefined);
    if (definitions.length === 0) return null;

    const choose = (definition: MeasurementDefinition) => {
        setListOpen(false);
        setChosen(definition);
    };

    const handleSubmit = async (values: MeasurementValue[], measuredAt: Date) => {
        const definition = chosen;
        setChosen(undefined);
        if (definition) await onSave(definition, values, measuredAt);
    };

    return (
        <div className="mb-2">
            <Button variant="primary" onClick={() => setListOpen(true)}>Inny pomiar</Button>
            <Modal show={listOpen} onHide={() => setListOpen(false)} scrollable>
                <Modal.Header closeButton>
                    <Modal.Title as="h5">Pomiary</Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    {definitions.map(definition => (
                        <Row key={definition.id} className="align-items-center py-1 border-bottom">
                            <Col><strong>{definition.name}</strong></Col>
                            <Col xs="auto">
                                <Button size="sm" onClick={() => choose(definition)}>Wybierz</Button>
                            </Col>
                        </Row>
                    ))}
                </Modal.Body>
            </Modal>
            <MeasurementEntryDialog
                definition={chosen}
                idPrefix="add-measurement"
                onSubmit={handleSubmit}
                onCancel={() => setChosen(undefined)}
            />
        </div>
    );
}
