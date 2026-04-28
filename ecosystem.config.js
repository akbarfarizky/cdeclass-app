module.exports = {
  apps: [
    {
      name: 'kelas-rps-co4-web',
      script: 'src/server.js',
      instances: 1,
      exec_mode: 'fork',
      max_memory_restart: '350M'
    }
  ]
};
