# Domínio monetário

O Financial Kitty representa dinheiro em unidades monetárias mínimas. O módulo atual aceita BRL, cuja unidade mínima é o centavo. As funções trabalham com valores monetários genéricos e podem ser executadas com Node.js ou no navegador. [Módulo monetário](../src/domain/money/money.js)

## Representação

| Campo         | Significado                                                         |
| ------------- | ------------------------------------------------------------------- |
| `amountMinor` | Quantidade de centavos como `Number` inteiro seguro.                |
| `currency`    | Código da moeda. O MVP aceita apenas `'BRL'`.                       |
| `scale`       | Número de casas decimais da moeda. Para BRL, a escala é sempre `2`. |

`createMoney(14999, 'BRL')` representa R$ 149,99. A quantia pode ser positiva, negativa ou zero e deve estar entre `Number.MIN_SAFE_INTEGER` e `Number.MAX_SAFE_INTEGER`, inclusive. Valores monetários criados pelo módulo são congelados, e `-0` é normalizado para `+0`.

## Operações

| Função                                  | Comportamento                                                                |
| --------------------------------------- | ---------------------------------------------------------------------------- |
| `createMoney(amountMinor, currency)`    | Valida a quantia e a moeda e cria um objeto monetário com a escala da moeda. |
| `equalMoney(first, second)`             | Valida os operandos e devolve `true` quando quantia e moeda coincidem.       |
| `addMoney(first, second)`               | Soma valores da mesma moeda e devolve um novo valor monetário.               |
| `subtractMoney(first, second)`          | Subtrai o segundo valor do primeiro e devolve um novo valor da mesma moeda.  |
| `parseMoney(decimalText, currency)`     | Converte texto decimal canônico em um valor monetário.                       |
| `roundHalfEven(numerator, denominator)` | Arredonda uma fração exata e devolve um `Number` inteiro seguro.             |

Comparação, soma e subtração aceitam objetos reconstruídos com os três campos válidos, inclusive quando esses objetos ainda estão mutáveis. As funções leem os operandos sem alterá-los. Soma e subtração validam o resultado antes de devolvê-lo.

## Formato decimal

`parseMoney()` aceita texto com dígitos antes do ponto, sinal de menos opcional e até duas casas decimais para BRL. Quando há ponto, deve haver pelo menos um dígito depois dele. A parte inteira admite `0` ou um número que começa de `1` a `9`. A conversão monta primeiro os dígitos dos centavos e então os converte para um inteiro.

| Texto      | Resultado em centavos |
| ---------- | --------------------- |
| `'150'`    | `15000`               |
| `'150.5'`  | `15050`               |
| `'0.29'`   | `29`                  |
| `'-0.00'`  | `0`                   |
| `'-10.50'` | `-1050`               |

O domínio rejeita separadores de milhar, vírgulas, símbolos monetários, notação científica, espaços, sinal de mais e zeros iniciais como em `'01'`. Quando houver entrada localizada na interface, a conversão para o formato canônico será responsabilidade da apresentação.

## Arredondamento Half Even

`roundHalfEven()` aceita `Number` inteiros seguros e `BigInt` como termos da fração, inclusive combinados. O denominador deve ser positivo. A função calcula quociente e resto com `BigInt` e arredonda para o inteiro mais próximo. Em empates, escolhe o inteiro par. Por exemplo, `5 / 2` vira `2`, `7 / 2` vira `4` e `-7 / 2` vira `-4`. O retorno é um `Number` inteiro seguro e zero é devolvido como `+0`.

Use esse auxiliar quando um cálculo racional produzir uma quantidade fracionária de centavos. A entrada textual com mais casas do que a moeda permite é rejeitada pelo parsing.

## Exceções

| Exceção       | Exemplos                                                                                           |
| ------------- | -------------------------------------------------------------------------------------------------- |
| `TypeError`   | Tipo incorreto, como passar `150` para `parseMoney()` ou omitir a escala de um operando monetário. |
| `SyntaxError` | Texto fora do formato decimal aceito, como `'1.'`, `'+10'` ou `'10,50'`.                           |
| `RangeError`  | Moeda sem suporte, escala incorreta, quantia fora da faixa ou precisão excessiva, como `'1.000'`.  |

Denominadores não positivos e resultados arredondados que excedem a faixa de inteiros seguros também geram `RangeError`.

## Exemplo de uso

Neste exemplo, um subtotal de R$ 10,30 recebe um desconto de 5%. A fração de 51,5 centavos arredonda para 52 centavos. O total após o desconto é R$ 9,78.

```js
import {
  addMoney,
  createMoney,
  equalMoney,
  parseMoney,
  roundHalfEven,
  subtractMoney,
} from './src/domain/money/money.js';

const subtotal = addMoney(parseMoney('10.10', 'BRL'), createMoney(20, 'BRL'));
const discountMinor = roundHalfEven(BigInt(subtotal.amountMinor) * 5n, 100n);
const total = subtractMoney(subtotal, createMoney(discountMinor, 'BRL'));

console.log(total.amountMinor); // 978
console.log(equalMoney(total, parseMoney('9.78', 'BRL'))); // true
```

Os testes cobrem criação, igualdade, aritmética, parsing, arredondamento, imutabilidade e casos de fronteira. [Testes do módulo](../tests/unit/domain/money/money.test.js)
