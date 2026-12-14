# estudos-pgm

Site de acompanhamento de estudos para a discursiva da PGM Curitiba (31/01/2027), feito a partir de `Cronograma PGM Curitiba.md`.

HTML, CSS e JavaScript puros, sem servidor. Os dados ficam salvos no navegador (localStorage); use **Ajustes → Exportar backup** de vez em quando.

## Abas

- **Hoje:** data, dias que faltam, o que fazer agora (fuso America/Sao_Paulo), botão "Feito", cronômetro e lista do que ficou atrasado.
- **Cronograma:** todos os dias, por semana, com barra de progresso.
- **Correções:** registra enunciado e resposta, gera o texto para correção pelo barema, lê as notas e os pontos a revisar da correção colada e mostra a evolução das notas.

## Publicar no GitHub Pages

1. No GitHub, abra o repositório → **Settings → Pages**.
2. Em *Build and deployment*, escolha **Deploy from a branch**, a branch desejada e a pasta **/ (root)**.
3. Salve. Em alguns minutos o site fica em `https://<usuário>.github.io/estudos-pgm/`.

## Arquivos

- `index.html`, `styles.css`, `app.js`: o site.
- `data.js`: o cronograma, transcrito do anexo. Para mudar um tema, edite só este arquivo.
