# Datas, períodos e prazos

O domínio usa datas de calendário para competência e vencimento. Um instante identifica um momento, como o registro de uma operação, e pode ser representado em UTC. A data de referência de uma consulta é o dia que corresponde ao instante informado no fuso aplicável.

## Data de calendário

`parseCalendarDate(dateText)` recebe uma string no formato estrito `YYYY-MM-DD` e devolve o mesmo texto após a validação. O calendário é gregoriano e aceita anos de `0001` a `9999`. Por exemplo, `2024-02-29` é válida e `2026-02-29` é inválida.

`compareCalendarDates(first, second)` valida as duas datas e retorna `-1` quando a primeira vem antes da segunda, `0` quando são iguais e `1` quando a primeira vem depois. A largura fixa de ano, mês e dia permite ordenar as strings válidas diretamente. [Módulo de calendário](../src/domain/dates/calendar-date.js)

## Períodos financeiros

Os períodos seguem a regra `[início, fim)`. `isDateInPeriod(date, start, end)` valida as três datas e verifica se `start <= date` e `date < end`. No período de `2026-12-01` até `2027-01-01`, o dia 1º de dezembro está incluído, enquanto 1º de janeiro pertence ao período seguinte. Limites iguais formam um período vazio. Um fim anterior ao início gera `RangeError`.

## Data de referência e fuso

`getReferenceDate(instant, profileTimeZone, dueTimeZone)` recebe um objeto `Date` válido, aplica a regra de fuso e devolve uma data de calendário. O chamador pode fornecer o mesmo instante para todos os lançamentos de uma consulta.

- Com fuso de vencimento informado, a função usa esse fuso, como `Europe/Lisbon`.
- Quando o fuso de vencimento é `undefined`, `null` ou `''`, a função usa o fuso financeiro do perfil, como `America/Sao_Paulo`.

O fuso indica em qual calendário local se calcula «hoje». A data de vencimento cadastrada permanece a mesma. O fuso do vencimento representa o lugar em que o prazo vale. [Módulo de data de referência](../src/domain/dates/reference-date.js)

## Situação de prazo

`getDueStatus({ dueDate, referenceDate, hasActivePendingBalance })` calcula a situação de prazo. A indicação de pendência ativa é um booleano. A data de vencimento pode ser omitida ou recebida como `null`.

| Retorno          | Situação            | Condição                                                             |
| ---------------- | ------------------- | -------------------------------------------------------------------- |
| `not-applicable` | Prazo não aplicável | A obrigação está sem pendência ativa.                                |
| `no-due-date`    | Sem vencimento      | Há pendência ativa e a data de vencimento está ausente.              |
| `overdue`        | Vencido             | Há pendência ativa e o vencimento é anterior à data de referência.   |
| `due-today`      | Vence hoje          | Há pendência ativa e o vencimento coincide com a data de referência. |
| `upcoming`       | A vencer            | Há pendência ativa e o vencimento é posterior à data de referência.  |

A função compara as datas quando há pendência ativa e vencimento informado. O código de situação pode ser convertido em um rótulo pela apresentação. [Módulo de prazo](../src/domain/transactions/due-status.js)

## Erros de validação

| Exceção       | Exemplos                                                                                                                                                              |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TypeError`   | Data de calendário de tipo diferente de string, instante de tipo diferente de `Date`, fuso de tipo incorreto ou indicador de pendência de tipo diferente de booleano. |
| `SyntaxError` | Texto fora do formato `YYYY-MM-DD`, como `'17/12/2026'`.                                                                                                              |
| `RangeError`  | Dia inexistente, ano fora do intervalo, instante inválido, fuso desconhecido ou período invertido.                                                                    |

## Exemplo de uso

No mesmo instante, um lançamento com vencimento no dia 17 pode estar a vencer no fuso do perfil e vencer hoje no fuso informado para o prazo. Os dois cálculos recebem a mesma data de vencimento.

```js
import { isDateInPeriod, parseCalendarDate } from './src/domain/dates/calendar-date.js';
import { getReferenceDate } from './src/domain/dates/reference-date.js';
import { getDueStatus } from './src/domain/transactions/due-status.js';

const instant = new Date('2026-12-17T00:30:00Z');
const profileTimeZone = 'America/Sao_Paulo';
const dueDate = parseCalendarDate('2026-12-17');
const obligation = { dueDate, hasActivePendingBalance: true };

const lisbonDate = getReferenceDate(instant, profileTimeZone, 'Europe/Lisbon');
const profileDate = getReferenceDate(instant, profileTimeZone);

console.log(isDateInPeriod(dueDate, '2026-12-16', '2026-12-17')); // false
console.log(getDueStatus({ ...obligation, referenceDate: lisbonDate })); // due-today
console.log(getDueStatus({ ...obligation, referenceDate: profileDate })); // upcoming
```

Os testes são executados com instantes fixos e cobrem anos bissextos, ordenação, limites de períodos, passagem de dia entre fusos e situação de prazo. [Calendário](../tests/unit/domain/dates/calendar-date.test.js) · [Data de referência](../tests/unit/domain/dates/reference-date.test.js) · [Prazo](../tests/unit/domain/transactions/due-status.test.js)
