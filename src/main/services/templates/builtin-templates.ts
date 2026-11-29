import type { Locale } from '@shared/schemas/settings'

interface BuiltinTemplate {
  key: string
  name: Record<Locale, string>
  description: Record<Locale, string>
  content: Record<Locale, string>
}

/** Templates shipped with the app (not files, so they cannot be deleted by accident). */
export const BUILTIN_TEMPLATES: BuiltinTemplate[] = [
  {
    key: 'meeting',
    name: { en: 'Meeting notes', 'pt-BR': 'Ata de reunião' },
    description: {
      en: 'Attendees, agenda, decisions and action items.',
      'pt-BR': 'Participantes, pauta, decisões e próximos passos.'
    },
    content: {
      en: '# {{title}}\n\n**Date:** {{date}} · **Project:** {{project}}\n\n## Attendees\n\n- \n\n## Agenda\n\n1. \n\n## Notes\n\n\n\n## Decisions\n\n- \n\n## Action items\n\n- [ ] \n',
      'pt-BR':
        '# {{title}}\n\n**Data:** {{date}} · **Projeto:** {{project}}\n\n## Participantes\n\n- \n\n## Pauta\n\n1. \n\n## Anotações\n\n\n\n## Decisões\n\n- \n\n## Próximos passos\n\n- [ ] \n'
    }
  },
  {
    key: 'daily-log',
    name: { en: 'Daily log', 'pt-BR': 'Diário de trabalho' },
    description: {
      en: 'What was done, what is next and blockers.',
      'pt-BR': 'O que foi feito, o que vem a seguir e bloqueios.'
    },
    content: {
      en: '# {{title}}\n\n_{{date}}_\n\n## Done\n\n- \n\n## Next\n\n- [ ] \n\n## Blockers\n\n- \n',
      'pt-BR':
        '# {{title}}\n\n_{{date}}_\n\n## Feito\n\n- \n\n## Próximo\n\n- [ ] \n\n## Bloqueios\n\n- \n'
    }
  },
  {
    key: 'project-brief',
    name: { en: 'Project brief', 'pt-BR': 'Briefing de projeto' },
    description: {
      en: 'Goal, scope, stakeholders and milestones.',
      'pt-BR': 'Objetivo, escopo, envolvidos e marcos.'
    },
    content: {
      en: '# {{title}}\n\n## Goal\n\n\n\n## Scope\n\n**In scope**\n\n- \n\n**Out of scope**\n\n- \n\n## Stakeholders\n\n| Name | Role |\n| --- | --- |\n|  |  |\n\n## Milestones\n\n- [ ] \n\n## Risks\n\n- \n',
      'pt-BR':
        '# {{title}}\n\n## Objetivo\n\n\n\n## Escopo\n\n**Dentro do escopo**\n\n- \n\n**Fora do escopo**\n\n- \n\n## Envolvidos\n\n| Nome | Papel |\n| --- | --- |\n|  |  |\n\n## Marcos\n\n- [ ] \n\n## Riscos\n\n- \n'
    }
  },
  {
    key: 'bug-report',
    name: { en: 'Bug report', 'pt-BR': 'Relato de bug' },
    description: {
      en: 'Steps to reproduce, expected and actual behaviour.',
      'pt-BR': 'Passos para reproduzir, resultado esperado e obtido.'
    },
    content: {
      en: '# {{title}}\n\n**Reported:** {{datetime}}\n\n## Steps to reproduce\n\n1. \n\n## Expected\n\n\n\n## Actual\n\n\n\n## Environment\n\n- Version: \n- OS: \n\n```text\n\n```\n',
      'pt-BR':
        '# {{title}}\n\n**Relatado em:** {{datetime}}\n\n## Passos para reproduzir\n\n1. \n\n## Esperado\n\n\n\n## Obtido\n\n\n\n## Ambiente\n\n- Versão: \n- SO: \n\n```text\n\n```\n'
    }
  },
  {
    key: 'decision',
    name: { en: 'Decision record', 'pt-BR': 'Registro de decisão' },
    description: {
      en: 'Context, options considered and the decision.',
      'pt-BR': 'Contexto, opções avaliadas e a decisão.'
    },
    content: {
      en: '# {{title}}\n\n**Date:** {{date}}\n\n## Context\n\n\n\n## Options\n\n1. \n2. \n\n## Decision\n\n\n\n## Consequences\n\n- \n',
      'pt-BR':
        '# {{title}}\n\n**Data:** {{date}}\n\n## Contexto\n\n\n\n## Opções\n\n1. \n2. \n\n## Decisão\n\n\n\n## Consequências\n\n- \n'
    }
  }
]
