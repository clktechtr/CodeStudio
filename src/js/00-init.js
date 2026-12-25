        let editor;
        let activeTheme = 'monokai';
        let fontSize = 14;
        let autoRun = false;
        let lastSource = '';
        let testTimeout = null;
        let autoRunTimer = null;
        let saveTimer = null;
        let lastGenerated = null;
        let project = { name: 'proje', files: {}, bins: {}, active: '' };
        const sessions = {};
        const libTexts = {};
        const APP_VERSION = 'v105';   // tek kaynak: telemetri, yedek ve arayüz bu değeri kullanır
        const STORE_KEY = 'codestudio_v3';
        const OLD_STORE_KEY = 'codestudio_v2';
        const JS_EXT = ['js', 'jsx', 'ts', 'tsx'];
        const MODULE_EXT = ['js', 'jsx', 'ts', 'tsx', 'json', 'css'];
        const ENTRY_NAMES = ['main.jsx', 'main.tsx', 'index.jsx', 'index.tsx', 'App.jsx', 'App.tsx', 'main.js', 'main.ts', 'index.js', 'index.ts'];
        const TEST_RE = /\.(test|spec)\.[jt]sx?$/;
        const MODE_MAP = {
            js: 'javascript', ts: 'typescript', jsx: 'jsx', tsx: 'tsx',
            html: 'html', py: 'python', cpp: 'c_cpp', ino: 'c_cpp', css: 'css',
            json: 'json', md: 'markdown', java: 'java', kt: 'kotlin',
            swift: 'swift', php: 'php', sql: 'sql', xml: 'xml',
            sh: 'sh', go: 'golang', rs: 'rust', rb: 'ruby', yml: 'yaml', yaml: 'yaml'
        };
