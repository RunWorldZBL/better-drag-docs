import type { Locale } from '../app/context.tsx'
import type { Format } from './options.ts'
import { extensions, type Project } from './project.ts'

const help: Record<Locale, { web: string; native: string }> = {
  en: {
    web: 'Open index.html directly for an offline preview. Edit the files in src/ and run these commands with Node 24. Better Drag is included locally. Other dependencies need a package cache or a connection. The build goes to src/dist/ and leaves the original snapshot intact.',
    native:
      'This archive contains a React Native component. In an existing project using the versions in package.json, copy the component and local package to the project root, install the package, import the component and run your usual Android or iOS build.',
  },
  'zh-CN': {
    web: '双击 index.html 即可离线预览。要修改示例，请编辑 src/ 并用 Node 24 运行以下命令。Better Drag 已随包附带，其他依赖需要本地缓存或联网安装。构建结果位于 src/dist/，根目录的离线预览保持原样。',
    native:
      '压缩包包含 React Native 组件。在使用 package.json 所列版本的现有项目中，将组件和本地依赖包复制到项目根目录，安装依赖包，导入组件，再按项目原有流程构建 Android 或 iOS 应用。',
  },
  'zh-TW': {
    web: '直接開啟 index.html 即可離線預覽。若要修改範例，請編輯 src/ 並使用 Node 24 執行以下指令。已隨附 Better Drag，其他相依套件需透過本機快取或連線安裝。建置結果位於 src/dist/，根目錄的離線預覽維持原樣。',
    native:
      '壓縮檔包含 React Native 元件。請在採用 package.json 所列版本的現有專案中，將元件和本機套件複製到專案根目錄，安裝套件、匯入元件，再依專案原有流程建置 Android 或 iOS 應用程式。',
  },
  ja: {
    web: 'index.html を直接開くとオフラインでプレビューできます。変更するには src/ 内を編集し、Node 24 で次のコマンドを実行します。Better Drag は同梱されています。他の依存パッケージにはローカルキャッシュまたはネット接続が必要です。ビルド先は src/dist/ で、元のプレビューは変わりません。',
    native:
      'React Native 用のコンポーネントが入っています。package.json に記載されたバージョンを使う既存のプロジェクトのルートにコンポーネントとパッケージをコピーし、パッケージをインストールしてコンポーネントをインポートします。通常の手順で Android または iOS 向けにビルドしてください。',
  },
  ko: {
    web: 'index.html을 직접 열면 오프라인으로 미리 볼 수 있습니다. 예제를 수정하려면 src/의 파일을 편집한 후 Node 24에서 다음 명령을 실행하세요. Better Drag는 함께 제공됩니다. 다른 종속 항목은 캐시나 인터넷 연결이 필요합니다. 빌드 결과는 src/dist/에 저장되며 원본 미리보기는 유지됩니다.',
    native:
      '이 압축 파일에는 React Native 컴포넌트가 들어 있습니다. package.json에 명시된 버전을 사용하는 기존 프로젝트의 루트에 컴포넌트와 패키지를 복사하세요. 패키지를 설치하고 컴포넌트를 가져온 후 기존 방식으로 Android 또는 iOS 앱을 빌드하세요.',
  },
  de: {
    web: 'Öffne index.html direkt für die Offline-Vorschau. Bearbeite die Dateien in src/ und führe die folgenden Befehle mit Node 24 aus. Better Drag ist enthalten. Für andere Abhängigkeiten brauchst du einen lokalen Cache oder eine Internetverbindung. Das Ergebnis liegt in src/dist/. Die ursprüngliche Vorschau bleibt erhalten.',
    native:
      'Das Archiv enthält eine React-Native-Komponente. Kopiere die Komponente und das lokale Paket in das Stammverzeichnis eines bestehenden Projekts mit den Versionen aus package.json. Installiere das Paket, importiere die Komponente und erstelle wie gewohnt den Android- oder iOS-Build.',
  },
  fr: {
    web: 'Ouvrez directement index.html pour un aperçu hors ligne. Modifiez les fichiers de src/ et exécutez les commandes suivantes avec Node 24. Better Drag est inclus. Les autres dépendances nécessitent un cache local ou une connexion. La compilation écrit dans src/dist/ et conserve l’aperçu initial.',
    native:
      'Cette archive contient un composant React Native. Copiez le composant et le paquet local à la racine d’un projet existant qui utilise les versions de package.json. Installez le paquet, importez le composant et compilez votre application Android ou iOS comme d’habitude.',
  },
  es: {
    web: 'Abre index.html directamente para ver el ejemplo sin conexión. Edita los archivos de src/ y ejecuta los siguientes comandos con Node 24. Better Drag está incluido. Las demás dependencias requieren una caché local o conexión a Internet. La compilación se guarda en src/dist/ y conserva la vista previa original.',
    native:
      'El archivo incluye un componente de React Native. Copia el componente y el paquete local en la raíz de un proyecto existente que use las versiones de package.json. Instala el paquete, importa el componente y compila la aplicación para Android o iOS como de costumbre.',
  },
  'pt-BR': {
    web: 'Abra index.html diretamente para ver o exemplo offline. Edite os arquivos em src/ e execute os comandos abaixo com o Node 24. O Better Drag já está incluído. As outras dependências exigem um cache local ou conexão com a internet. A compilação fica em src/dist/ e preserva a prévia original.',
    native:
      'O arquivo contém um componente React Native. Copie o componente e o pacote local para a raiz de um projeto existente que use as versões de package.json. Instale o pacote, importe o componente e compile o aplicativo para Android ou iOS como de costume.',
  },
  ru: {
    web: 'Откройте index.html напрямую для просмотра без интернета. Измените файлы в src/ и выполните команды ниже с Node 24. Пакет Better Drag уже включён. Для остальных зависимостей нужен локальный кеш или интернет. Результат сборки появится в src/dist/, а исходная версия останется без изменений.',
    native:
      'В архиве находится компонент React Native. Скопируйте компонент и локальный пакет в корень существующего проекта с версиями из package.json. Установите пакет, импортируйте компонент и соберите приложение для Android или iOS обычным способом.',
  },
}

export function instructions(
  project: Project,
  format: Format,
  release: { filename: string; sha256: string; version: string },
) {
  const guide = help[project.locale]
  const { filename } = release
  const details =
    format === 'native'
      ? `${guide.native}

- App.tsx
- ${filename}

    npm install ./${filename}`
      : `${guide.web}

- src/main.${extensions[format]}
- src/demo.${format === 'js' ? 'js' : 'ts'}
- src/style.css
- src/labels.json

    npm install
    npm run dev
    npm run build`
  return `# ${project.title}

${details}

Better Drag ${release.version} · ${format}

- ${filename}
- SHA-256 ${release.sha256}
`
}
