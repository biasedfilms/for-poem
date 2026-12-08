export default [
  { ignores: ['dist/**', 'node_modules/**', 'test-results/**'] },
  { files: ['**/*.js'], languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    rules: { 'no-dupe-keys':'error', 'no-unreachable':'error', 'no-unsafe-finally':'error', 'no-constant-condition':['error',{checkLoops:false}], 'valid-typeof':'error', 'no-debugger':'error' } }
];
