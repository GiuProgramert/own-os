import { useState, type SubmitEvent } from "react";
import {
  estimatedInterest,
  isValidLocalDate,
  nextCollection,
  paraguayToday,
  validateCdaTerms,
  validateInvestment,
  type AccountResponse,
  type CdaTermsRequest,
  type InterestFrequency,
  type InvestmentKind,
  type InvestmentResponse,
} from "@repo/shared";
import { LoaderCircle } from "lucide-react";
import { AmountInput } from "@/components/finances/amount-input";
import { ColorField } from "@/components/finances/color-field";
import { ColorSelect } from "@/components/finances/color-select";
import { DatePicker } from "@/components/finances/date-picker";
import { DecimalInput } from "@/components/finances/decimal-input";
import { FormError } from "@/components/finances/page-states";
import { RecordSummary } from "@/components/finances/record-summary";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { errorText, financesApi } from "@/lib/finances/api";
import { formatDay, formatGs } from "@/lib/finances/format";
import { FREQUENCY_LABELS } from "@/lib/finances/investments";
import { accountOptions } from "@/lib/finances/options";
import { fieldA11y } from "@/lib/form";

interface FormState {
  kind: InvestmentKind;
  name: string;
  color: string;
  institution: string;
  principal: number | null;
  annualRate: number | null;
  interestFrequency: InterestFrequency;
  startDate: string;
  maturityDate: string;
  payoutAccountId: string | null;
  sourceAccountId: string | null;
}

type Errors = Partial<Record<keyof FormState, string>>;

interface InvestmentFormProps {
  accounts: AccountResponse[];
  /** The investment to edit. */
  investment?: InvestmentResponse;
  /** The bank account to convert into an investment. */
  convertAccount?: AccountResponse;
  onSaved: (investment: InvestmentResponse) => void;
  onCancel: () => void;
}

function initialForm(investment?: InvestmentResponse, convertAccount?: AccountResponse): FormState {
  const cda = investment?.cda;

  return {
    kind: investment?.kind ?? "cda",
    name: investment?.name ?? convertAccount?.name ?? "",
    color: investment?.color ?? convertAccount?.color ?? "#000000",
    institution: cda?.institution ?? "",
    // Converting: the principal is the account's balance (0 if negative).
    principal:
      cda?.principal ??
      (convertAccount ? Math.max(convertAccount.currentBalance, 0) || null : null),
    annualRate: cda?.annualRate ?? null,
    interestFrequency: cda?.interestFrequency ?? "monthly",
    startDate: cda?.startDate ?? paraguayToday(),
    maturityDate: cda?.maturityDate ?? "",
    payoutAccountId: cda?.payoutAccount?.id ?? null,
    sourceAccountId: null,
  };
}

/** «Nueva inversión», «Convertir en inversión» and «Editar inversión» (spec 5.12). */
export function InvestmentForm({
  accounts,
  investment,
  convertAccount,
  onSaved,
  onCancel,
}: InvestmentFormProps) {
  const [form, setForm] = useState<FormState>(() => initialForm(investment, convertAccount));
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isCda = form.kind === "cda";
  const isNewCda = isCda && !investment && !convertAccount;
  const bankAccounts = accounts.filter(
    (account) => account.kind === "bank" && account.id !== convertAccount?.id,
  );
  const frequencyOptions = Object.entries(FREQUENCY_LABELS).map(([value, label]) => ({
    value,
    label,
  }));

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  function cdaBody() {
    return {
      institution: form.institution,
      principal: form.principal ?? undefined,
      annualRate: form.annualRate ?? undefined,
      startDate: form.startDate,
      maturityDate: form.maturityDate,
      interestFrequency: form.interestFrequency,
      payoutAccountId: form.payoutAccountId ?? undefined,
      sourceAccountId: isNewCda ? (form.sourceAccountId ?? undefined) : undefined,
    };
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const cda = cdaBody();
    const invalid: Errors = {
      ...validateInvestment(form),
      ...(isCda ? validateCdaTerms(cda, { needsSource: isNewCda }) : {}),
    };

    setErrors(invalid);
    if (Object.values(invalid).some(Boolean)) return;

    setSaving(true);
    setServerError(null);

    try {
      // Validated above: every term is set.
      const terms = isCda ? (cda as CdaTermsRequest & { sourceAccountId?: string }) : undefined;
      const saved = investment
        ? await financesApi.updateInvestment(investment.id, {
            name: form.name,
            color: form.color,
            cda: terms,
          })
        : await financesApi.createInvestment({
            name: form.name,
            color: form.color,
            kind: form.kind,
            convertAccountId: convertAccount?.id,
            cda: terms,
          });

      onSaved(saved);
    } catch (error) {
      setServerError(errorText(error));
      setSaving(false);
    }
  }

  const source = bankAccounts.find((account) => account.id === form.sourceAccountId);
  const canPreview =
    isCda &&
    form.principal !== null &&
    form.annualRate !== null &&
    isValidLocalDate(form.startDate) &&
    isValidLocalDate(form.maturityDate) &&
    form.maturityDate > form.startDate;
  const schedule = canPreview
    ? {
        principal: form.principal as number,
        annualRate: form.annualRate as number,
        startDate: form.startDate,
        maturityDate: form.maturityDate,
        interestFrequency: form.interestFrequency,
      }
    : null;
  const firstCollection = schedule ? nextCollection(schedule, 0) : null;
  const preview: [string, string][] = schedule
    ? [
        ["Interés estimado por cobro", `≈ ${formatGs(estimatedInterest(schedule))}`],
        ["Primer cobro", firstCollection ? formatDay(firstCollection) : "—"],
      ]
    : [];

  if (schedule && isNewCda) {
    preview.push([
      "Transferencia de capital",
      `${formatGs(schedule.principal)}${source ? ` desde ${source.name}` : ""}`,
    ]);
  }

  return (
    <Card className="max-w-2xl">
      <CardContent>
        <form
          noValidate
          className="flex flex-col gap-5"
          onSubmit={(event) => void handleSubmit(event)}
        >
          <FormError title="No se pudo guardar la inversión" message={serverError} />

          <div className="flex flex-col gap-1.5">
            <span id="investment-kind" className="text-sm font-medium">
              Tipo
            </span>
            <RadioGroup
              aria-labelledby="investment-kind"
              value={form.kind}
              // The kind never changes after creation.
              disabled={saving || !!investment}
              className="flex h-10 items-center gap-6"
              onValueChange={(value) => set("kind", value as InvestmentKind)}
            >
              <Label>
                <RadioGroupItem value="cda" />
                CDA
              </Label>
              <Label>
                <RadioGroupItem value="mutual_fund" />
                Fondo mutuo
              </Label>
            </RadioGroup>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <FormField id="investment-name" label="Nombre" error={errors.name}>
              <Input
                {...fieldA11y("investment-name", errors.name)}
                value={form.name}
                maxLength={100}
                disabled={saving}
                onChange={(event) => set("name", event.target.value)}
              />
            </FormField>
            <ColorField
              id="investment-color"
              value={form.color}
              error={errors.color}
              disabled={saving}
              onChange={(color) => set("color", color)}
            />
          </div>

          {isCda && (
            <>
              <div className="grid gap-5 sm:grid-cols-2">
                <FormField id="investment-institution" label="Entidad" error={errors.institution}>
                  <Input
                    {...fieldA11y("investment-institution", errors.institution)}
                    value={form.institution}
                    maxLength={100}
                    disabled={saving}
                    onChange={(event) => set("institution", event.target.value)}
                  />
                </FormField>
                <AmountInput
                  id="investment-principal"
                  label="Capital"
                  value={form.principal}
                  error={errors.principal}
                  disabled={saving}
                  onChange={(principal) => set("principal", principal)}
                />
                <FormField id="investment-rate" label="Tasa anual (%)" error={errors.annualRate}>
                  <DecimalInput
                    {...fieldA11y("investment-rate", errors.annualRate)}
                    invalid={!!errors.annualRate}
                    value={form.annualRate}
                    disabled={saving}
                    onChange={(rate) => set("annualRate", rate)}
                  />
                </FormField>
                <FormField id="investment-frequency" label="Frecuencia de pago">
                  <ColorSelect
                    id="investment-frequency"
                    options={frequencyOptions}
                    value={form.interestFrequency}
                    placeholder="Elegí la frecuencia"
                    disabled={saving}
                    onChange={(value) => set("interestFrequency", value as InterestFrequency)}
                  />
                </FormField>
                <FormField id="investment-start" label="Inicio" error={errors.startDate}>
                  <DatePicker
                    {...fieldA11y("investment-start", errors.startDate)}
                    invalid={!!errors.startDate}
                    value={form.startDate}
                    disabled={saving}
                    onChange={(day) => set("startDate", day)}
                  />
                </FormField>
                <FormField id="investment-maturity" label="Vencimiento" error={errors.maturityDate}>
                  <DatePicker
                    {...fieldA11y("investment-maturity", errors.maturityDate)}
                    invalid={!!errors.maturityDate}
                    value={form.maturityDate}
                    disabled={saving}
                    onChange={(day) => set("maturityDate", day)}
                  />
                </FormField>
                <FormField
                  id="investment-payout"
                  label="Cuenta de cobro"
                  error={errors.payoutAccountId}
                >
                  <ColorSelect
                    {...fieldA11y("investment-payout", errors.payoutAccountId)}
                    invalid={!!errors.payoutAccountId}
                    options={accountOptions(bankAccounts)}
                    value={form.payoutAccountId}
                    placeholder="Elegí la cuenta de cobro"
                    disabled={saving}
                    onChange={(id) => set("payoutAccountId", id)}
                  />
                </FormField>
                {isNewCda && (
                  <FormField
                    id="investment-source"
                    label="Cuenta de origen del capital"
                    error={errors.sourceAccountId}
                  >
                    <ColorSelect
                      {...fieldA11y("investment-source", errors.sourceAccountId)}
                      invalid={!!errors.sourceAccountId}
                      options={accountOptions(bankAccounts)}
                      value={form.sourceAccountId}
                      placeholder="Elegí de qué cuenta sale"
                      disabled={saving}
                      onChange={(id) => set("sourceAccountId", id)}
                    />
                  </FormField>
                )}
              </div>
              {preview.length > 0 && <RecordSummary lines={preview} />}
            </>
          )}

          <div className="flex gap-2">
            <Button type="submit" disabled={saving}>
              {saving && <LoaderCircle className="animate-spin" />}
              {investment ? "Guardar" : convertAccount ? "Convertir" : "Crear"}
            </Button>
            <Button type="button" variant="ghost" disabled={saving} onClick={onCancel}>
              Cancelar
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
