# Gestão de Aluguel de Salão

Projeto web local para gerenciar contratos, agenda, financeiro, custos fixos, fornecedores, brinquedos, orçamentos, relatórios e backups.

## Como abrir

Abra o arquivo `index.html` diretamente no navegador.

Também é possível servir a pasta com qualquer servidor estático local, mas o projeto não precisa de instalação, build, Node.js ou banco de dados para funcionar.

## Dados

Os dados ficam salvos no `localStorage` do navegador:

- `gestao_salao_v2`: dados principais do sistema
- `gestao_salao_auth`: usuário e senha local do administrador
- `gestao_salao_session`: sessão atual
- `gestao_salao_landlord_signature`: assinatura salva do locador
- `gestao_salao_auto_backup_enabled`: preferência de backup automático
- `gestao_salao_auto_backup_data`: cópia automática local

Use a área de Configurações do sistema para exportar/importar backup JSON.

## Arquivos principais

- `index.html`: estrutura das telas e formulários
- `styles.css`: estilos visuais
- `app.js`: regras de negócio, persistência local e interações

## Observações

O sistema é totalmente local. Se ele for aberto em outro navegador ou em outro perfil do navegador, os dados salvos anteriormente não aparecem até importar um backup JSON.
