@echo off
rem Instala o P.AI 3 como aplicativo de janela (atalho no menu Iniciar e botao de atualizar),
rem com o codigo desta pasta. Rodar de novo atualiza a instalacao. Os dados do app ficam.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalador\instalar.ps1" %*
pause
