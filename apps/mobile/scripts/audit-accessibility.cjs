
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

// ==========================================
// DIRECTORIOS DE AUDITORÍA
// ==========================================

const directories = [

  'app',

  'src/components',

];

let total = 0;
let missingRole = 0;
let missingLabel = 0;
let missingInputLabel = 0;

// ==========================================
// BUSCAR ARCHIVOS TSX
// ==========================================

function getFiles(directory) {

  const files = [];

  for (const entry of fs.readdirSync(
    directory,
    { withFileTypes: true }
  )) {

    const file = path.join(
      directory,
      entry.name
    );

    if (entry.isDirectory()) {

      files.push(...getFiles(file));

    } else if (entry.name.endsWith('.tsx')) {

      files.push(file);

    }

  }

  return files;

}

// ==========================================
// AUDITAR ARCHIVOS
// ==========================================

for (const directory of directories) {

  for (const file of getFiles(directory)) {

    const content = fs.readFileSync(
      file,
      'utf8'
    );

    const source = ts.createSourceFile(

      file,

      content,

      ts.ScriptTarget.Latest,

      true,

      ts.ScriptKind.TSX

    );

    function visit(node) {

      if (

        ts.isJsxOpeningElement(node) ||

        ts.isJsxSelfClosingElement(node)

      ) {

        const tag =
          node.tagName.getText(source);

        const attributes =
          node.attributes.properties

            .filter(attribute =>
              ts.isJsxAttribute(attribute)
            )

            .map(attribute =>
              attribute.name.getText(source)
            );

        const line =

          source.getLineAndCharacterOfPosition(
            node.getStart(source)
          ).line + 1;

        if (

          tag === 'Pressable' ||

          tag === 'TouchableOpacity'

        ) {

          total++;

          if (!attributes.includes(
            'accessibilityRole'
          )) {

            missingRole++;

            console.log(
              `[ROL] ${file}:${line}`
            );

          }

          if (!attributes.includes(
            'accessibilityLabel'
          )) {

            missingLabel++;

            console.log(
              `[ETIQUETA] ${file}:${line}`
            );

          }

        }

        if (tag === 'TextInput') {

          if (

            !attributes.includes(
              'accessibilityLabel'
            ) &&

            !attributes.includes(
              'accessibilityLabelledBy'
            )

          ) {

            missingInputLabel++;

            console.log(
              `[CAMPO] ${file}:${line}`
            );

          }

        }

      }

      ts.forEachChild(node, visit);

    }

    visit(source);

  }

}

// ==========================================
// RESULTADOS
// ==========================================

console.log('');

console.log(
  '========================================'
);

console.log(
  ' AUDITORÍA DE ACCESIBILIDAD TEXTILFLOW'
);

console.log(
  '========================================'
);

console.log(
  `Botones analizados: ${total}`
);

console.log(
  `Sin rol explícito: ${missingRole}`
);

console.log(
  `Sin etiqueta explícita: ${missingLabel}`
);

console.log(
  `Campos por revisar: ${missingInputLabel}`
);

console.log('');

console.log(
  'Auditoría finalizada. No se modificaron archivos.'
);
