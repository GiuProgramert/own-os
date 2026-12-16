import { useState, type ReactNode, type SubmitEvent } from "react";
import { Link } from "@tanstack/react-router";
import { paraguayNow, type AccountResponse, type InvestmentResponse } from "@repo/shared";
import { LoaderCircle } from "lucide-react";
import { AmountInput } from "@/components/finances/amount-input";
import { ColorSelect } from "@/components/finances/color-select";
import { DateTimePicker } from "@/components/finances/date-picker";
import { DecimalInput } from "@/components/finances/decimal-input";
import { FormError } from "@/components/finances/page-states";
import { RecordSummary } from "@/components/finances/record-summary";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { errorText, financesApi } from "@/lib/finances/api";
import { formatGs } from "@/lib/finances/format";
import { formatDecimal, formatUnits } from "@/lib/finances/investments";
import { accountOptions } from "@/lib/finances/options";

type InvestmentAction = "interest" | "contribute" | "withdraw" | "valuation";

interface InvestmentActionDialogProps {
  /** The dialog to show, for `investment`; closed when `null`. */
  action: InvestmentAction | null;
  investment: InvestmentResponse | null;
  accounts: AccountResponse[];
  /** Whether the page is the investment's detail (the valuation links to it otherwise). */
  onDetail?: boolean;
  onClose: () => void;
  onSaved: () => void;
}

/** The actions of an investment that record money (spec 5.12). */
export function InvestmentActionDialog({
  action,
  investment,
  onClose,
  ...props
}: InvestmentActionDialogProps) {
  const open = action !== null && investment !== null;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        {open && action === "interest" && (
          <InterestForm investment={investment} {...props} onClose={onClose} />
        )}
        {open && (action === "contribute" || action === "withdraw") && (
          <FundOperationForm
            investment={investment}
            direction={action === "contribute" ? "in" : "out"}
            {...props}
            onClose={onClose}
          />
        )}
        {open && action === "valuation" && (
          <ValuationForm investment={investment} {...props} onClose={onClose} />
        )}
      </DialogContent>
    </Dialog>
  );
}

interface FormProps {
  investment: InvestmentResponse;
  accounts: AccountResponse[];
  onDetail?: boolean;
  onClose: () => void;
  onSaved: () => void;
}

/** Saving state shared by the three forms: runs `save`, then closes or shows the error. */
function useSave(onSaved: () => void, onClose: () => void) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(save: () => Promise<unknown>) {
    setSaving(true);
    setError(null);

    try {
      await save();
      onSaved();
      onClose();
    } catch (err) {
      setError(errorText(err));
      setSaving(false);
    }
  }

  return { saving, error, run };
}

function Actions({ saving, label }: { saving: boolean; label: string }) {
  return (
    <div className="flex gap-2">
      <Button type="submit" disabled={saving}>
        {saving && <LoaderCircle className="animate-spin" />}
        {label}
      </Button>
      <DialogClose render={<Button type="button" variant="outline" disabled={saving} />}>
        Cancelar
      </DialogClose>
    </div>
  );
}

function Header({ title, description }: { title: string; description: ReactNode }) {
  return (
    <DialogHeader>
      <DialogTitle>{title}</DialogTitle>
      <DialogDescription>{description}</DialogDescription>
    </DialogHeader>
  );
}

/** «Registrar cobro – <CDA>»: interest credited to a bank account. */
function InterestForm({ investment, accounts, onSaved, onClose }: FormProps) {
  const cda = investment.cda;
  const bankAccounts = accounts.filter((account) => account.kind === "bank");
  const [accountId, setAccountId] = useState<string | null>(cda?.payoutAccount?.id ?? null);
  const [date, setDate] = useState(
    cda?.nextCollection ? `${cda.nextCollection}T00:00` : paraguayNow(),
  );
  const [amount, setAmount] = useState<number | null>(cda?.estimatedInterest ?? null);
  const [description, setDescription] = useState(`Intereses CDA ${investment.name}`);
  const { saving, error, run } = useSave(onSaved, onClose);
  const [fieldError, setFieldError] = useState<string | null>(null);

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!accountId) return setFieldError("Elegí la cuenta de cobro");
    if (amount === null) return setFieldError("El monto debe ser mayor a cero");

    setFieldError(null);
    void run(() =>
      financesApi.createCdaInterest(investment.id, {
        payoutAccountId: accountId,
        amount,
        date,
        description,
      }),
    );
  }

  const collectionNumber = (cda?.collectionCount ?? 0) + 1;

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={handleSubmit}>
      <Header
        title={`Registrar cobro – ${investment.name}`}
        description={`Cobro ${collectionNumber} de ${cda?.totalCollections ?? 1} · se acredita en la cuenta de cobro.`}
      />
      <FormError title="No se pudo registrar el cobro" message={error ?? fieldError} />
      <FormField id="interest-account" label="Cuenta de cobro">
        <ColorSelect
          id="interest-account"
          options={accountOptions(bankAccounts)}
          value={accountId}
          placeholder="Elegí la cuenta de cobro"
          disabled={saving}
          onChange={setAccountId}
        />
      </FormField>
      <FormField id="interest-date" label="Fecha">
        <DateTimePicker id="interest-date" value={date} disabled={saving} onChange={setDate} />
      </FormField>
      <div className="flex flex-col gap-1.5">
        <AmountInput id="interest-amount" value={amount} disabled={saving} onChange={setAmount} />
        <p className="text-xs text-muted-foreground">
          Estimado: capital × tasa. Corregilo con lo que cobraste.
        </p>
      </div>
      <FormField id="interest-description" label="Descripción">
        <Input
          id="interest-description"
          value={description}
          maxLength={255}
          disabled={saving}
          onChange={(event) => setDescription(event.target.value)}
        />
      </FormField>
      <Actions saving={saving} label="Registrar cobro" />
    </form>
  );
}

/** «Aportar – <fondo>» / «Retirar – <fondo>»: a transfer with the operation's unit value. */
function FundOperationForm({
  investment,
  accounts,
  direction,
  onSaved,
  onClose,
}: FormProps & { direction: "in" | "out" }) {
  const isContribution = direction === "in";
  const bankAccounts = accounts.filter((account) => account.kind === "bank");
  const primary = bankAccounts.find((account) => account.isPrimary);
  const [accountId, setAccountId] = useState<string | null>(primary?.id ?? null);
  const [date, setDate] = useState(paraguayNow());
  const [amount, setAmount] = useState<number | null>(null);
  const [unitValue, setUnitValue] = useState<number | null>(investment.fund?.lastUnitValue ?? null);
  const [description, setDescription] = useState(
    isContribution ? `Aporte a ${investment.name}` : `Retiro de ${investment.name}`,
  );
  const [fieldError, setFieldError] = useState<string | null>(null);
  const { saving, error, run } = useSave(onSaved, onClose);

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!accountId) return setFieldError("Elegí una cuenta");
    if (amount === null) return setFieldError("El monto debe ser mayor a cero");
    if (unitValue === null) return setFieldError("El valor cuota es requerido");
    if (unitValue <= 0) return setFieldError("El valor cuota debe ser mayor a cero");

    setFieldError(null);
    void run(() =>
      financesApi.createFundOperation(investment.id, {
        accountId,
        direction,
        amount,
        unitValue,
        date,
        description,
      }),
    );
  }

  const units = amount !== null && unitValue ? amount / unitValue : null;
  const currentUnits = investment.fund?.units ?? 0;
  const unitsAfter = units === null ? null : currentUnits + (isContribution ? units : -units);

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={handleSubmit}>
      <Header
        title={`${isContribution ? "Aportar" : "Retirar"} – ${investment.name}`}
        description={
          isContribution
            ? "Transfiere el monto desde una cuenta bancaria al fondo."
            : "Transfiere el monto del fondo a una cuenta bancaria."
        }
      />
      <FormError
        title={isContribution ? "No se pudo aportar" : "No se pudo retirar"}
        message={error ?? fieldError}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="fund-account" label={isContribution ? "Desde" : "Hacia"}>
          <ColorSelect
            id="fund-account"
            options={accountOptions(bankAccounts)}
            value={accountId}
            placeholder="Elegí una cuenta"
            disabled={saving}
            onChange={setAccountId}
          />
        </FormField>
        <FormField id="fund-date" label="Fecha">
          <DateTimePicker id="fund-date" value={date} disabled={saving} onChange={setDate} />
        </FormField>
        <AmountInput id="fund-amount" value={amount} disabled={saving} onChange={setAmount} />
        <FormField id="fund-unit-value" label="Valor cuota">
          <DecimalInput
            id="fund-unit-value"
            value={unitValue}
            disabled={saving}
            onChange={setUnitValue}
          />
        </FormField>
      </div>
      <FormField id="fund-description" label="Descripción">
        <Input
          id="fund-description"
          value={description}
          maxLength={255}
          disabled={saving}
          onChange={(event) => setDescription(event.target.value)}
        />
      </FormField>
      {units !== null && unitsAfter !== null && (
        <RecordSummary
          lines={[
            [isContribution ? "Compra" : "Vende", `${formatUnits(units)} cuotapartes`],
            [
              isContribution ? "Cuotapartes después del aporte" : "Cuotapartes después del retiro",
              formatUnits(unitsAfter),
            ],
          ]}
        />
      )}
      <Actions saving={saving} label={isContribution ? "Aportar" : "Retirar"} />
    </form>
  );
}

/** «Actualizar valor – <fondo>»: brings the balance to units × unit value. */
function ValuationForm({ investment, onDetail, onSaved, onClose }: FormProps) {
  const fund = investment.fund;
  const [unitValue, setUnitValue] = useState<number | null>(fund?.lastUnitValue ?? null);
  const [date, setDate] = useState(paraguayNow());
  const [fieldError, setFieldError] = useState<string | null>(null);
  const { saving, error, run } = useSave(onSaved, onClose);
  const title = `Actualizar valor – ${investment.name}`;

  if (!fund || fund.missingUnitValues > 0) {
    return (
      <div className="flex flex-col gap-4">
        <Header
          title={title}
          description="Hay aportes o retiros sin valor cuota. Completalos en el detalle del fondo."
        />
        <div className="flex gap-2">
          {!onDetail && (
            <Button
              nativeButton={false}
              render={
                <Link
                  to="/finances/investments/$investmentId"
                  params={{ investmentId: investment.id }}
                />
              }
            >
              Ir al detalle
            </Button>
          )}
          <DialogClose render={<Button variant="outline" />}>Cerrar</DialogClose>
        </div>
      </div>
    );
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    if (unitValue === null || unitValue <= 0) {
      return setFieldError("El valor cuota debe ser mayor a cero");
    }

    setFieldError(null);
    void run(() => financesApi.registerFundValuation(investment.id, { unitValue, date }));
  }

  const target = unitValue ? Math.round(fund.units * unitValue) : null;
  const difference = target === null ? null : target - investment.currentValue;

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={handleSubmit}>
      <Header
        title={title}
        description={`${formatUnits(fund.units)} cuotapartes · valor registrado ${formatGs(investment.currentValue)}`}
      />
      <FormError title="No se pudo actualizar el valor" message={error ?? fieldError} />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="valuation-unit-value" label="Valor cuota">
          <DecimalInput
            id="valuation-unit-value"
            value={unitValue}
            disabled={saving}
            onChange={setUnitValue}
          />
        </FormField>
        <FormField id="valuation-date" label="Fecha">
          <DateTimePicker id="valuation-date" value={date} disabled={saving} onChange={setDate} />
        </FormField>
      </div>
      {target !== null && difference !== null && unitValue !== null && (
        <>
          <RecordSummary
            lines={[
              [`${formatUnits(fund.units)} × ${formatDecimal(unitValue)}`, formatGs(target)],
              ["Ajuste a registrar", formatGs(difference, { signed: true })],
            ]}
          />
          <p className="text-xs text-muted-foreground">
            Se registra como «Actualización de valor cuota» con el tipo «Rendimientos de
            inversiones».
          </p>
        </>
      )}
      <Actions saving={saving} label="Actualizar valor" />
    </form>
  );
}
