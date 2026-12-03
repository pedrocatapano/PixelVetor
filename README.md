# PixelVetor

**Conversor de imagens e vetorizador no navegador.** O PixelVetor é a evolução do Generator SVG.

**[Abrir a ferramenta](https://pedrocatapano.github.io/PixelVetor/)** · [Código-fonte](https://github.com/pedrocatapano/PixelVetor)

## Conversões disponíveis

| Entrada | Formatos de saída |
| --- | --- |
| SVG | PNG, JPEG, WebP |
| PNG | JPEG, WebP, SVG |
| JPEG | PNG, WebP, SVG |
| WebP | PNG, JPEG, SVG |

1. Em **Entrada**, abra um arquivo ou selecione **Código SVG**, cole o conteúdo e clique em **Carregar código SVG**. Você também pode usar o exemplo ou arrastar um arquivo para a área de seleção.
2. Selecione o formato de saída. Para JPEG ou WebP, ajuste a qualidade se quiser.
3. Clique em **Converter**. Em **Saída**, confira a prévia e baixe o arquivo. Se a saída for SVG, abra **Código SVG** para inspecionar o texto ou clique em **Copiar código SVG**.

### Dois modos para gerar SVG

- **Vetorizar imagem**: transforma a imagem em caminhos vetoriais editáveis, agrupando regiões de cores aproximadas. Prioriza ícones, logotipos e ilustrações; fotos podem ficar pixelizadas e gerar SVGs maiores.
- **Incorporar imagem original**: guarda o arquivo raster dentro do SVG, sem recodificar seus pixels. A aparência é preservada, mas a imagem não passa a ter formas editáveis.

## Rodar localmente

Clone o repositório e abra `index.html` em um navegador recente. Não há instalação ou build. Para servir a pasta por HTTP, execute `python -m http.server 8000` e abra `http://localhost:8000`.

## Implementação e limites

- HTML, CSS e JavaScript, sem dependências externas. A conversão usa Canvas e o próprio codificador do navegador; arquivos não são enviados a um servidor.
- Limite de entrada: 20 MB por arquivo. Saídas raster maiores são redimensionadas proporcionalmente para até 4.096 px no maior lado. A vetorização analisa até 384 px no maior lado antes de escalar os caminhos para as dimensões originais.
- JPEG preenche transparência com fundo branco. PNG e WebP podem manter transparência. A exportação WebP depende do suporte do navegador.
- A saída é estática: animação e metadados não são preservados nas conversões via Canvas. SVGs devem ser autocontidos: scripts e referências externas não fazem parte da saída.
- O GitHub Pages serve `index.html`. O endereço antigo `GeradorSVG_Imagem.html` aponta para a página principal.
