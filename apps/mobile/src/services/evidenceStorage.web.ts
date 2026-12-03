
import type {
  QualityEvidence,
} from '../types/quality';

const DATABASE_NAME =
  'textilflow-evidence';

const DATABASE_VERSION = 1;

const STORE_NAME =
  'quality-images';

const URI_PREFIX =
  'indexeddb://quality-images/';

// ABRIR BASE DE DATOS

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(
        new Error(
          'El navegador no admite IndexedDB.'
        )
      );

      return;
    }

    const request = indexedDB.open(
      DATABASE_NAME,
      DATABASE_VERSION
    );

    request.onupgradeneeded = () => {
      const database = request.result;

      if (
        !database.objectStoreNames.contains(
          STORE_NAME
        )
      ) {
        database.createObjectStore(
          STORE_NAME
        );
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject(
        new Error(
          'No se pudo abrir el almacenamiento de fotografías.'
        )
      );
    };
  });
}

// OBTENER IDENTIFICADOR

function getFileKey(
  uri: string
): string {
  if (!uri.startsWith(URI_PREFIX)) {
    throw new Error(
      'Identificador de evidencia inválido.'
    );
  }

  const key = uri.slice(
    URI_PREFIX.length
  );

  if (!key) {
    throw new Error(
      'Identificador de evidencia vacío.'
    );
  }

  return key;
}

// LEER FOTOGRAFÍA ALMACENADA

async function readStoredBlob(
  uri: string
): Promise<Blob> {
  const key = getFileKey(uri);

  const database =
    await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction =
      database.transaction(
        STORE_NAME,
        'readonly'
      );

    const store =
      transaction.objectStore(
        STORE_NAME
      );

    const request = store.get(key);

    request.onsuccess = () => {
      if (
        !(request.result instanceof Blob)
      ) {
        reject(
          new Error(
            'La fotografía no está disponible.'
          )
        );

        return;
      }

      resolve(request.result);
    };

    request.onerror = () => {
      reject(
        new Error(
          'No se pudo recuperar la fotografía.'
        )
      );
    };

    transaction.oncomplete = () => {
      database.close();
    };

    transaction.onabort = () => {
      database.close();

      reject(
        new Error(
          'La lectura fue cancelada.'
        )
      );
    };
  });
}

// LEER IMAGEN DESDE URI

async function readBlob(
  uri: string
): Promise<Blob> {
  if (uri.startsWith(URI_PREFIX)) {
    return readStoredBlob(uri);
  }

  const response = await fetch(uri);

  if (!response.ok) {
    throw new Error(
      'No se pudo leer la fotografía.'
    );
  }

  return response.blob();
}

// GUARDAR FOTOGRAFÍA

export async function saveEvidenceFile(
  sourceUri: string,
  fileName: string
): Promise<string> {
  if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png)$/.test(fileName)) {
    throw new Error(
      'Nombre de archivo inválido.'
    );
  }

  const blob =
    await readBlob(sourceUri);

  const database =
    await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction =
      database.transaction(
        STORE_NAME,
        'readwrite'
      );

    const store =
      transaction.objectStore(
        STORE_NAME
      );

    store.add(blob, fileName);

    transaction.oncomplete = () => {
      database.close();

      resolve(
        `${URI_PREFIX}${fileName}`
      );
    };

    transaction.onerror = () => {
      reject(
        new Error(
          'No se pudo guardar la fotografía.'
        )
      );
    };

    transaction.onabort = () => {
      database.close();

      reject(
        new Error(
          'El almacenamiento fue cancelado.'
        )
      );
    };
  });
}

// OBTENER TAMAÑO REAL

export async function getEvidenceFileSize(
  uri: string
): Promise<number> {
  const blob = await readBlob(uri);

  return blob.size;
}

// OBTENER CABECERA DEL ARCHIVO

export async function readEvidenceHeader(
  uri: string
): Promise<Uint8Array> {
  const blob = await readBlob(uri);

  const buffer = await blob
    .slice(0, 12)
    .arrayBuffer();

  return new Uint8Array(buffer);
}

// OBTENER URI PARA VISUALIZACIÓN

export async function resolveEvidenceUri(
  evidence: QualityEvidence
): Promise<string> {
  if (evidence.storage !== 'web') {
    throw new Error(
      'Tipo de almacenamiento incompatible.'
    );
  }

  const blob = await readStoredBlob(
    evidence.uri
  );

  return URL.createObjectURL(blob);
}

// ELIMINAR FOTOGRAFÍA

export async function deleteEvidenceFile(
  uri: string
): Promise<void> {
  const key = getFileKey(uri);

  const database =
    await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction =
      database.transaction(
        STORE_NAME,
        'readwrite'
      );

    const store =
      transaction.objectStore(
        STORE_NAME
      );

    store.delete(key);

    transaction.oncomplete = () => {
      database.close();

      resolve();
    };

    transaction.onerror = () => {
      reject(
        new Error(
          'No se pudo eliminar la fotografía.'
        )
      );
    };

    transaction.onabort = () => {
      database.close();

      reject(
        new Error(
          'La eliminación fue cancelada.'
        )
      );
    };
  });
}

// LIBERAR URI TEMPORAL

export function releaseEvidenceUri(
  uri: string
): void {
  if (uri.startsWith('blob:')) {
    URL.revokeObjectURL(uri);
  }
}
