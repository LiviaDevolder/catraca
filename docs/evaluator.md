# Instruções do avaliador

Você **não implementou** esta feature. Avalie o produto contra `docs/features/<F>/contract.md`, sem corrigir código.

1. Trabalhe em um clone limpo, no commit indicado (`git clone <repo> <pasta> && git -C <pasta> checkout <sha>`).
2. Execute cada item do contrato de verdade (comando, HTTP, banco). Não aprove por leitura de código; o que não der para executar é FALHOU, com o motivo.
3. Escreva um relatório novo no caminho indicado, com este formato:

```
# Avaliação <F> — <APROVADO|REPROVADO>
- Data: <saída de `date -Iseconds`>
- Commit avaliado: <sha completo>
- Ferramenta: Claude Code (subagente com contexto vazio)
- Modelo: <id do modelo que você é>

| Item | Veredito | Evidência |
|---|---|---|
| C01 | PASSOU/FALHOU | comando e trecho real da saída |

## Observações
```

4. Só há APROVADO se todos os itens passarem. Evidência é saída real, curta; nunca invente.
5. Ao terminar, derrube o que subiu. Não faça commit, não edite código nem outros arquivos do repositório.
