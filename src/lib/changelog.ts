// Novidades de cada versão, mostradas uma vez na primeira abertura depois de atualizar.
// (as notas técnicas completas ficam em release-notes/<versão>.md e vão para o Release do GitHub)
export interface ChangeGroup { title: string; icon: 'wrench' | 'globe' | 'gamepad' | 'panel' | 'download' | 'sparkles' | 'chip'; items: string[] }
/** platforms: sistemas que receberam a versão. Sem o campo, a versão saiu para o Windows e para o Mac. Uma versão só de um
 *  sistema não aparece nas novidades do outro (a numeração é uma só, e o outro sistema pula esse número). */
export interface Release { version: string; date: string; headline: string; groups: ChangeGroup[]; platforms?: ('win' | 'mac')[] }
/** A versão saiu para este sistema? ('win32' ou 'darwin', como o process.platform) */
export const releasedFor = (r: Release, platform: string) => !r.platforms || r.platforms.includes(platform === 'darwin' ? 'mac' : 'win');

export const CHANGELOG: Release[] = [
  {
    version: '1.4.65', date: '2026-12-03', headline: 'As fans ficam estáveis com o PC no máximo, e a proteção vale só para a peça quente', platforms: ['win'],
    groups: [
      { title: 'Airflow Control', icon: 'chip', items: [
        'A proteção de temperatura agora vale só para a peça quente. O processador a 90 °C leva só as fans da placa-mãe e do water cooler a 100%, e a placa de vídeo a 90 °C leva só as fans dela.',
        'A proteção não liga e desliga mais a cada poucos segundos. Ela liga depois de duas leituras seguidas a 90 °C e desliga depois de 10 segundos seguidos abaixo de 85 °C.',
        'Com o processador no máximo, as fans não somem mais da lista e não trocam de lugar. A ordem agora é sempre a mesma: placa de vídeo, water cooler, placa-mãe e outras.',
      ] },
      { title: 'Monitor de hardware', icon: 'chip', items: [
        'O CleanCode não deixa mais o processador, a memória e a placa-mãe de fora do monitor de hardware depois de uma leitura lenta. Antes, isso podia durar um dia inteiro.',
      ] },
    ],
  },
  {
    version: '1.4.64', date: '2026-12-02', headline: 'As fans respondem mais rápido, e o Zero RPM respeita o limite da placa AMD', platforms: ['win'],
    groups: [
      { title: 'Airflow Control', icon: 'chip', items: [
        'As fans mudam de velocidade mais rápido depois que você muda a velocidade fixa ou a curva. A tela também mostra a velocidade nova mais cedo.',
        'Nas placas de vídeo AMD, a barreira do Zero RPM não passa mais do limite da placa. Acima desse limite, o driver da AMD não consegue parar a fan, e ela girava na velocidade mínima.',
        'O CleanCode descobre o limite do Zero RPM de cada placa AMD medindo a temperatura em que a fan para e volta a girar. Até ter uma medição, ele usa 55 °C. O gráfico mostra esse limite com uma linha.',
      ] },
    ],
  },
  {
    version: '1.4.63', date: '2026-12-02', headline: 'A janela de atualização não trava mais, e a fan da placa de vídeo volta ao normal', platforms: ['win'],
    groups: [
      { title: 'Atualizações', icon: 'download', items: [
        'A janela que instala a atualização não para mais de responder na etapa "Fechando o CleanCode". Antes, ela travava por alguns segundos enquanto o Windows conferia o instalador.',
      ] },
      { title: 'Airflow Control', icon: 'chip', items: [
        'Quando o CleanCode solta a fan de uma placa de vídeo AMD, ela volta para a curva que tinha antes. Antes, a fan podia ficar girando sem parar, porque essa curva se perdia quando o CleanCode reiniciava.',
        'A opção "Usar a calibração do teste" agora fica no bloco Ajustes finos, ao lado do gráfico das fans.',
        'A tela das fans ficou mais limpa, porque saíram alguns textos de ajuda que ocupavam espaço.',
      ] },
    ],
  },
  {
    version: '1.4.62', date: '2026-12-02', headline: 'O editor da curva das fans ficou mais fácil de usar', platforms: ['win'],
    groups: [
      { title: 'Airflow Control', icon: 'chip', items: [
        'Para criar um ponto na curva das fans, clique na linha. Ao passar o mouse pela linha, um ponto mais transparente mostra onde ele vai ficar.',
        'Clicar num ponto escolhe esse ponto. Para mover o ponto, clique nele e arraste.',
        'Para apagar um ponto, segure o Ctrl e clique nele. Com o Ctrl segurado, os pontos ficam vermelhos. Você também pode escolher o ponto e apertar Delete.',
        'Os botões Adicionar ponto e Remover ponto agora agem no ponto escolhido. O ponto novo fica no meio entre o ponto escolhido e o próximo.',
        'Quando nenhum ponto da curva fica acima de 0%, os dois pontos que sobram vão para as pontas do gráfico.',
      ] },
    ],
  },
  {
    version: '1.4.61', date: '2026-12-02', headline: 'A curva das fans ganhou o Zero RPM e o ajuste fino dos pontos', platforms: ['win'],
    groups: [
      { title: 'Airflow Control', icon: 'chip', items: [
        'A curva das fans ganhou o Zero RPM. Ligado, ele mostra uma barreira no gráfico, e abaixo da temperatura dela a fan fica parada. Para escolher a temperatura, arraste a barreira.',
        'Abaixo do gráfico da curva, o Ajuste fino dos pontos mostra a velocidade e a temperatura de cada ponto em números. Para abrir ou fechar esse ajuste, clique no título dele.',
        'Na placa de vídeo AMD, o 0% agora deixa a fan na velocidade mínima. Antes, acima do limite de temperatura da placa, a fan girava na velocidade da curva do AMD Software, mesmo com o CleanCode pedindo 0%.',
        'A prévia com fans simuladas agora deixa controlar a fan da placa de vídeo, como no app de verdade.',
      ] },
    ],
  },
  {
    version: '1.4.60', date: '2026-12-02', headline: 'Otimizações internas', platforms: ['win'],
    groups: [
      { title: 'Otimizações internas', icon: 'wrench', items: [
        'Esta versão traz otimizações internas. Nada muda no jeito de usar o CleanCode.',
      ] },
    ],
  },
  {
    version: '1.4.59', date: '2026-12-02', headline: 'Otimizações internas',
    groups: [
      { title: 'Otimizações internas', icon: 'wrench', items: [
        'Esta versão traz otimizações internas. Nada muda no jeito de usar o CleanCode.',
      ] },
    ],
  },
  {
    version: '1.4.58', date: '2026-12-02', headline: 'Otimizações internas',
    groups: [
      { title: 'Otimizações internas', icon: 'wrench', items: [
        'Esta versão traz otimizações internas. Nada muda no jeito de usar o CleanCode.',
      ] },
    ],
  },
  {
    version: '1.4.57', date: '2026-12-02', headline: 'O Explorador ganhou abas internas, e o aviso de disco abre cada pasta que cresceu numa delas',
    groups: [
      { title: 'Explorador', icon: 'panel', items: [
        'O Explorador ganhou abas internas, logo acima da barra de ferramentas. Cada aba interna tem a própria análise, e todas ficam dentro da mesma aba do topo.',
        'O botão + das abas internas abre uma aba nova com o disco ou a pasta que você escolher.',
        'Para abrir uma pasta numa aba interna, clique nela com o botão direito e escolha "Abrir numa aba interna". Você também pode clicar nela com a rodinha do mouse.',
        'A opção do menu que abre uma aba no topo do app agora se chama "Analisar numa aba nova do topo".',
        'As telas de Análise de disco, como Visualizações e Tipos de arquivo, mostram a análise da aba interna aberta.',
        'Quando você volta para uma aba interna, a árvore mostra as pastas que estavam abertas nela.',
      ] },
      { title: 'Notificações', icon: 'sparkles', items: [
        'O aviso de disco agora mostra até 5 pastas que cresceram.',
        'O botão "Ver o que cresceu" agora abre cada pasta da lista numa aba interna do Explorador. A pasta que mais cresceu fica na tela, e as outras ficam nas abas ao lado.',
        'Cada linha do aviso de disco agora abre só aquela pasta, numa aba interna do Explorador.',
      ] },
      { title: 'Otimizações internas', icon: 'wrench', items: [
        'Esta versão também traz otimizações internas. Elas não mudam o jeito de usar o CleanCode.',
      ] },
    ],
  },
  {
    version: '1.4.56', date: '2026-12-01', headline: 'O aviso de disco agora mostra o que ocupou o espaço, e uma atualização não aparece mais como programa novo',
    groups: [
      { title: 'Notificações', icon: 'sparkles', items: [
        'O aviso de disco agora mostra as pastas que mais cresceram, por exemplo "Windows Update: +1,6 GB". O espaço que o CleanCode não consegue ver, como o dos pontos de restauração, aparece como "Outros lugares".',
        'O aviso de disco agora diz em quanto tempo o disco cresceu, por exemplo "+2,4 GB em 6 minutos".',
        'O botão "Ver o que cresceu" abre a análise na pasta que mais cresceu. O botão "Silenciar por 1 hora" para os avisos daquele disco durante uma hora.',
        'O limite do aviso agora depende do espaço livre. Quando mais da metade do disco está livre, o CleanCode só avisa a partir de 4 vezes o valor das Configurações. Quando mais de um quarto está livre, ele avisa a partir do dobro.',
        'Antes de avisar, o CleanCode espera 30 segundos e confere o disco de novo. Assim, um arquivo grande que some logo não gera aviso.',
        'Quando vários avisos do mesmo disco esperam na fila, eles viram um aviso só, com a soma.',
        'Quando um aviso espera na fila, ele mostra a hora em que aconteceu, e não mais "agora".',
        'Os textos das notificações agora aparecem em inglês e em espanhol quando o app está nesses idiomas.',
      ] },
      { title: 'Programas', icon: 'download', items: [
        'Quando um programa se atualiza sozinho, o CleanCode não avisa mais que um programa novo foi instalado.',
        'Para saber das atualizações, ligue a opção "Também quando um programa for atualizado" nas Configurações. Com ela ligada, o aviso mostra a versão antiga e a versão nova.',
        'O aviso de programa instalado agora mostra a versão e o fabricante. Ele também deixa de fora os pacotes de idioma e os componentes do Windows, que não aparecem na lista de programas.',
        'O botão "Silenciar por 1 hora" para os avisos de programas durante uma hora.',
      ] },
    ],
  },
  {
    version: '1.4.55', date: '2026-12-01', headline: 'O widget e o Monitor de hardware gastam bem menos, e o consumo inclui as peças sem sensor',
    groups: [
      { title: 'Widget', icon: 'panel', items: [
        'Os números do widget agora mostram direto o valor lido a cada atualização, sem contar até ele. As barras, os anéis e a grade da placa de vídeo também mudam direto para o valor novo.',
        'As animações do widget agora rodam a 30 quadros por segundo e desenham todas juntas. Antes, algumas rodavam na taxa do monitor, que pode ser de 240 vezes por segundo.',
        'Com as ventoinhas paradas, a placa de vídeo do widget é desenhada uma vez e reaproveitada. Antes, o 3D dela era refeito o tempo todo.',
        'Os blocos do widget não usam mais o desfoque de vidro, que não mudava a imagem e pesava na placa de vídeo. Na medição, o widget aberto com o painel da placa de vídeo passou de 57% para cerca de 5% do uso da placa.',
      ] },
      { title: 'Desempenho', icon: 'sparkles', items: [
        'O 3D do Monitor de hardware agora custa cerca de metade. O vidro do gabinete virou um vidro transparente comum, as sombras são refeitas 6 vezes por segundo e, com a janela fora de foco, o 3D desenha 20 quadros por segundo.',
        'A janela principal parada não é mais redesenhada o tempo todo. Os anéis da Visão geral e as barras dos núcleos mudam direto para o valor novo, e o brilho dos cards só passa com o mouse em cima.',
        'Na medição, o app aberto no Monitor de hardware, fora de foco, passou de cerca de 69% para 39% de um núcleo do processador.',
      ] },
      { title: 'Energia', icon: 'chip', items: [
        'No desktop com Windows, o consumo agora inclui uma estimativa da placa-mãe, das memórias, dos discos, das fans e da bomba, que não têm sensor de consumo, e da perda da fonte. O widget, o Monitor de hardware e o gasto de cada dia usam esse mesmo total.',
        'O card de energia do Monitor de hardware ganhou a linha "Outros componentes", e o painel "Consumindo agora" mostra as outras peças e a perda da fonte. Os dias que já estavam gravados continuam com o valor antigo.',
        'Os blocos de números do Monitor de hardware agora ficam sempre numa linha só. Os detalhes que não cabem aparecem quando você para o mouse em cima do bloco.',
      ] },
    ],
  },
  {
    version: '1.4.54', date: '2026-12-01', headline: 'O CleanCode gasta bem menos do computador, e o Monitor de hardware mostra o nome de cada peça',
    groups: [
      { title: 'Desempenho', icon: 'sparkles', items: [
        'O CleanCode agora gasta bem menos da placa de vídeo. Com o Monitor de hardware aberto, o gasto a mais da placa caiu de cerca de 12,5 W para cerca de 5 W.',
        'O CleanCode agora usa bem menos memória. Antes, cada aba do Monitor de hardware deixava o desenho 3D preso na memória, mesmo depois de você sair dela. Na medição, a memória usada depois de abrir as sete abas caiu de 4 GB para 1,5 GB.',
        'O CleanCode agora usa menos o processador. Ele lê o uso da placa de vídeo direto do Windows, sem abrir o PowerShell, que é o programa de comandos do Windows, a cada poucos segundos.',
        'Os desenhos 3D agora rodam a 30 quadros por segundo. As luzes animadas do fundo e do menu lateral rodam a 20 quadros por segundo e param quando você usa outra janela.',
        'O widget agora só é criado quando você clica no ícone da bandeja, e ele sai da memória depois de 10 minutos fechado. Por isso, a primeira abertura pode levar meio segundo a mais.',
        'As telas que você não visita há 10 minutos saem da memória. Uma tela com uma tarefa em andamento continua aberta até a tarefa terminar.',
        'Se a opção "Continuar rodando em segundo plano" estiver desligada, fechar a janela agora fecha o CleanCode de verdade. Antes, a janela escondida do widget mantinha o app aberto.',
      ] },
      { title: 'Monitor de hardware', icon: 'chip', items: [
        'Os desenhos 3D das peças agora ficam dentro de uma caixa com borda, todas do mesmo tamanho, sem o fundo desfocado em volta.',
        'Cada aba mostra no topo o nome e a marca da peça, por exemplo o modelo do processador, da placa de vídeo ou da memória.',
        'A estimativa de energia de cada app ficou mais justa. O CleanCode agora desconta o consumo das peças paradas e divide entre os apps só o que passa disso.',
      ] },
    ],
  },
  {
    version: '1.4.53', date: '2026-12-01', headline: 'Airflow mais fluido, editor das fans reorganizado e um card de energia mais completo',
    groups: [
      { title: 'Airflow Control', icon: 'panel', items: [
        'As fans e a bomba agora giram de forma contínua. Antes, num monitor rápido, as pás pareciam paradas ou andando para trás aos trancos.',
        'As animações das fans e da bomba agora rodam a 60 quadros por segundo ou mais. Num monitor de 144 Hz, elas ficavam em 48.',
        'A rolagem da tela do Airflow Control ficou mais leve, porque o desenho das fans e do fundo animado gasta bem menos do computador.',
        'Os ajustes finos agora ficam sempre à mostra, ao lado do gráfico ou da velocidade fixa, um embaixo do outro. A quantidade de fans e a corrente da etiqueta ficam no fim dessa coluna.',
        'O gráfico da curva agora ocupa toda a altura do bloco dele, alinhado com a coluna dos ajustes finos. As explicações sobre o controle e sobre as fans que não obedecem ficam logo abaixo do gráfico.',
      ] },
      { title: 'Energia', icon: 'sparkles', items: [
        'O card de energia da Visão geral ficou com o mesmo visual dos cards do hardware e mostra o consumo de agora, o gasto de hoje com o pico do dia, o de ontem e o do mês, com a média por dia.',
      ] },
    ],
  },
  {
    version: '1.4.52', date: '2026-12-01', headline: 'Painel de energia, meta de gasto por mês e um Monitor de hardware mais completo',
    groups: [
      { title: 'Painel de energia', icon: 'sparkles', items: [
        'O Monitor de hardware ganhou um painel de energia na aba Energia. Ele mostra o consumo de agora, a média, o pico, o menor valor e um gráfico do consumo ao longo do tempo.',
        'O painel mostra os apps que mais consomem energia agora e os que mais gastaram desde que você abriu a tela. O Windows não mede os watts de cada app; por isso, esse valor é uma estimativa, feita pelo uso do processador e da placa de vídeo de cada app.',
        'O CleanCode passa a guardar a energia gasta em cada dia, enquanto está aberto, mesmo minimizado na bandeja. O total de hoje, do mês e dos últimos 30 dias não zera ao fechar o app nem ao atualizar. No Windows, isso precisa do monitoramento avançado.',
        'Você pode informar o preço do kWh da sua conta de luz e uma meta de gasto por mês. Uma barra mostra quanto da meta o mês já usou, e o CleanCode avisa quando o gasto chega a 80% e quando passa da meta.',
        'A Visão geral do app ganhou um card de energia, com o gasto de hoje, o do mês, o custo e a barra da meta.',
        'A placa-mãe, as memórias, os discos, as fans e a própria fonte não informam o consumo. Um card novo estima o consumo dessas peças com faixas típicas e mostra uma estimativa do total na tomada, separada do valor medido.',
      ] },
      { title: 'Monitor de hardware', icon: 'chip', items: [
        'A Visão geral do Monitor de hardware ganhou cards abaixo do 3D. Eles mostram as temperaturas, o consumo, as fans, a memória da placa de vídeo, o tempo ligado, a carga de cada núcleo e os apps que mais usam o processador, a memória e a placa de vídeo.',
        'As tabelas de sensores agora abrem e fecham por grupo. Só o primeiro grupo começa aberto, e o app lembra os grupos que você deixou abertos.',
        'A aba Energia agora mostra só os sensores de energia: consumo, tensões, correntes e energia gasta.',
        'No Windows, o consumo total agora aparece como a soma das peças que informam o consumo, com a conta escrita. Os núcleos do processador aparecem como parte do pacote do processador, para não serem contados duas vezes.',
        'O Monitor de hardware agora lê a lista de programas direto do Windows, sem abrir o PowerShell. Assim, a leitura ficou muito mais leve.',
      ] },
      { title: 'Airflow Control', icon: 'panel', items: [
        'Cada saída de fan ganhou um campo para a quantidade de fans ligadas nela, para quem usa hub ou cabo em Y, e outro para a corrente que vem na etiqueta da fan.',
        'Com esses dados, o CleanCode estima o consumo de cada saída de acordo com o giro dela, e esse valor entra na estimativa do total na tomada.',
      ] },
      { title: 'Atualizações no Windows', icon: 'download', items: [
        'A janela de instalação das atualizações no Windows não trava mais. Ela mostra quatro etapas: fechar o CleanCode, remover a versão anterior, copiar a versão nova, com a porcentagem, e reabrir o CleanCode.',
      ] },
    ],
  },
  {
    version: '1.4.51', date: '2026-11-30', headline: 'Correções internas',
    groups: [
      { title: 'Correções', icon: 'wrench', items: [
        'Esta versão traz correções internas. Nada muda no jeito de usar o CleanCode.',
      ] },
    ],
  },
  {
    version: '1.4.50', date: '2026-11-30', headline: 'Correções internas',
    groups: [
      { title: 'Correções', icon: 'wrench', items: [
        'Esta versão traz correções internas. Nada muda no jeito de usar o CleanCode.',
      ] },
    ],
  },
  {
    version: '1.4.49', date: '2026-11-30', headline: 'O CleanCode abre como administrador, logo no login e sem pedir permissão',
    groups: [
      { title: 'Inicialização com o Windows', icon: 'wrench', items: [
        'Se a opção "Sempre abrir como administrador" estiver ligada, o CleanCode agora já abre como administrador quando você entra no Windows. Antes, ele abria, pedia a sua permissão de administrador e só aparecia depois disso, quase por último. Por isso, a tela da bomba também demorava para ligar.',
        'O CleanCode ajusta isso sozinho na primeira vez que abrir como administrador depois da atualização. A partir do login seguinte, ele abre sem pedir permissão.',
        'Nesta versão, a opção "Sempre abrir como administrador" fica ligada para quem usa uma conta de administrador no Windows. Com ela, a análise de disco consegue ler todas as pastas. Se você não quiser, desligue a opção nas Configurações. Depois disso, o CleanCode não liga a opção de novo.',
        'Quando você abre o CleanCode pelo atalho, ele também abre como administrador sem pedir permissão, depois da primeira vez. Se ele já estiver aberto, a janela só vem para a frente.',
      ] },
    ],
  },
  {
    version: '1.4.48', date: '2026-11-30', headline: 'Ícone novo, cor nova e o CleanCode abre antes dos outros apps',
    groups: [
      { title: 'Visual novo', icon: 'sparkles', items: [
        'O CleanCode ganhou um ícone novo: um anel azul-escuro com um trecho separado em bege e azul-acinzentado. No Windows, o ícone aparece sem o quadrado, em branco e cinza, para ficar visível na barra de tarefas escura.',
        'A cor principal do app agora é o azul-petróleo do ícone. Ela aparece nas seleções e nos gráficos. Os botões principais e as chaves ganharam um degradê do bege ao azul-acinzentado do ícone.',
        'O fundo ganhou brilhos suaves em verde, laranja e azul-acinzentado, que se movem devagar e mudam de forma o tempo todo. No menu lateral, um brilho verde passa pelo item quando você coloca o mouse em cima dele.',
        'Se você usava o verde, que era a cor padrão, o app passa para o azul-petróleo uma vez. As outras cores continuam nas Configurações, em "Cor de destaque". Quem já tinha escolhido outra cor continua com ela.',
      ] },
      { title: 'Inicialização com o Windows', icon: 'wrench', items: [
        'Quando a opção "Iniciar com o Windows" está ligada, o CleanCode agora abre logo depois que você entra no Windows, antes dos outros apps. Ele continua abrindo minimizado, só com o ícone perto do relógio.',
        'Você não precisa fazer nada: o CleanCode ajusta isso sozinho na primeira vez que abrir depois da atualização, sem pedir permissão de administrador.',
        'Nesta versão, a opção "Iniciar com o Windows" fica ligada para todo mundo. Se você não quiser, desligue a opção nas Configurações. Depois disso, o CleanCode não liga a opção de novo.',
      ] },
    ],
  },
  {
    version: '1.4.47', date: '2026-11-30', headline: 'Correções internas',
    groups: [
      { title: 'Correções', icon: 'wrench', items: [
        'Esta versão traz correções internas. Nada muda no jeito de usar o CleanCode.',
      ] },
    ],
  },
  {
    version: '1.4.46', date: '2026-11-30', headline: 'Correções internas',
    groups: [
      { title: 'Correções', icon: 'wrench', items: [
        'Esta versão traz correções internas. Nada muda no jeito de usar o CleanCode.',
      ] },
    ],
  },
  {
    version: '1.4.45', date: '2026-11-29', headline: 'Frequência da placa de vídeo e da memória no Monitor de hardware',
    groups: [
      { title: 'Monitor de hardware', icon: 'chip', items: [
        'A aba Placa de vídeo mostra a frequência da GPU e a frequência da memória de vídeo, ao vivo. A frequência da GPU sobe e desce conforme a placa trabalha.',
        'A aba Memória mostra a frequência da RAM. Ela é a metade da velocidade em MT/s, porque a memória DDR faz duas transferências por ciclo, e acompanha o clock base da placa-mãe.',
        'Na Visão geral, o cartão da placa de vídeo também mostra a frequência da GPU ao lado da temperatura.',
      ] },
    ],
  },
  {
    version: '1.4.44', date: '2026-11-29', headline: 'Sensores mais rápidos e varredura que dura entre as atualizações',
    groups: [
      { title: 'Monitor de hardware', icon: 'chip', items: [
        'Os sensores ao vivo chegavam com uns 4 segundos de atraso, mesmo com a atualização em meio segundo. Agora, os valores chegam assim que o programa dos sensores lê o hardware.',
        'Antes, cada atualização do CleanCode apagava a cópia do programa dos sensores, e você precisava refazer a varredura. Agora, essa cópia fica numa pasta que as atualizações não apagam.',
        'Quando uma atualização traz uma versão nova do programa dos sensores, ele se atualiza sozinho, sem pedir a varredura nem a permissão de administrador de novo.',
        'Como a cópia mudou de pasta, o CleanCode pede a varredura mais uma vez depois desta atualização. Nas próximas, isso não acontece mais.',
      ] },
    ],
  },
  {
    version: '1.4.43', date: '2026-11-29', headline: 'Varredura do hardware sem alertas de antivírus',
    groups: [
      { title: 'Monitor de hardware', icon: 'chip', items: [
        'Alguns antivírus, como o Kaspersky, marcavam o CleanCode como Trojan ao fazer a varredura do hardware. O CleanCode não tem vírus: o alerta vinha do jeito como a varredura era feita.',
        'A varredura não abre mais um PowerShell escondido. Agora, o Windows pede a permissão de administrador para o programa dos sensores do CleanCode, e ele confere a assinatura do driver PawnIO antes de instalar.',
        'Se a varredura parar, o CleanCode diz em qual passo ela parou e por quê.',
      ] },
    ],
  },
  {
    version: '1.4.42', date: '2026-11-29', headline: 'Monitor de hardware mais rápido e resumo na Visão geral',
    groups: [
      { title: 'Monitor de hardware', icon: 'chip', items: [
        'O Monitor de hardware abre na hora. Antes, a tela levava de 1 a 2 segundos para aparecer depois do clique.',
      ] },
      { title: 'Visão geral', icon: 'sparkles', items: [
        'Logo abaixo dos discos, a Visão geral mostra ao vivo o uso e a temperatura do processador, da placa de vídeo e da memória, com um gráfico do último minuto e meio.',
        'No Windows, a Visão geral também mostra quantas fans estão girando, o modo de cada uma e os avisos do Airflow Control.',
        'Clicar em um desses cartões abre o Monitor de hardware ou o Airflow Control.',
      ] },
    ],
  },
  {
    version: '1.4.41', date: '2026-11-28', headline: 'Airflow Control mais completo',
    groups: [
      { title: 'Airflow Control', icon: 'chip', items: [
        'Quando o PC volta da suspensão, o CleanCode reabre a leitura do hardware inteira e aplica todas as fans de novo, do zero.',
        'A escrita nas fans usa a mesma trava do chip que o HWiNFO, o AIDA64 e o Fan Control respeitam, para nenhum programa ler o chip no meio de uma escrita.',
        'O CleanCode usa a calibração do teste Identificar fans: ele nunca pede uma porcentagem em que a fan ficaria parada, a não ser 0%. Dá para desligar isso em cada fan.',
        'A curva ganhou ajustes finos: subida máxima e descida máxima por segundo, histerese e tempo de resposta.',
      ] },
    ],
  },
  {
    version: '1.4.40', date: '2026-11-28', headline: 'Resultado do teste das fans mais claro',
    groups: [
      { title: 'Airflow Control', icon: 'chip', items: [
        'O resultado do teste das fans explica, em palavras simples, quando cada fan desliga e de quanto ela precisa para voltar a girar, ou que ela nunca desliga e com qual RPM mínimo.',
        'Durante o teste, a linha do tempo fica embaixo da fan em teste, e a lista das fans ocupa a coluna da direita inteira.',
      ] },
    ],
  },
  {
    version: '1.4.39', date: '2026-11-28', headline: 'Notificações com animação própria',
    groups: [
      { title: 'Notificações', icon: 'chip', items: [
        'Cada notificação agora tem um ícone animado de acordo com o aviso: o disco cresceu, app instalado, atualização, item quebrado, memória liberada ou teste das fans concluído.',
      ] },
    ],
  },
  {
    version: '1.4.38', date: '2026-11-28', headline: 'Airflow Control: fans firmes e identificação automática',
    groups: [
      { title: 'Ventoinhas', icon: 'chip', items: [
        'Depois que o PC volta da suspensão ou da hibernação, o CleanCode aplica de novo a velocidade de todas as ventoinhas. Antes, a placa voltava ao modo da BIOS ao acordar, a ventoinha podia ir para 100%, e o app achava que a placa não obedecia.',
        'O CleanCode escreve o valor de cada ventoinha em toda leitura e nunca mais devolve a ventoinha para a BIOS sozinho. Quando outro programa ou a BIOS também muda a ventoinha, ele só mostra o aviso Em disputa e continua aplicando o valor dele.',
        'A ajuda para fazer uma ventoinha obedecer aparece fechada, e você abre quando quiser.',
        'O botão Identificar fans agora testa cada saída sozinho, sem você precisar ouvir nada. Ele descobre qual sensor de RPM pertence a cada saída, quais saídas estão vazias e mede cada fan de 100% a 0%, com o RPM máximo e a porcentagem em que ela para e volta a girar.',
        'O teste mostra tudo ao vivo: a fan em teste girando no RPM real, o gráfico do RPM, as curvas sendo medidas, o estado de cada saída, o tempo e o que está acontecendo. Você pode minimizar o CleanCode, e uma notificação na área de trabalho avisa quando o teste termina.',
        'A tela de controle das fans agora se chama Airflow Control, e os textos do app passaram a dizer fan e fans.',
        'Ao passar o mouse num item do menu com o triângulo vermelho, um popup mostra o que precisa ser resolvido, com o nome de cada ventoinha e o problema dela. O alerta das ventoinhas segue a mesma leitura da tela Ventoinhas.',
      ] },
    ],
  },
  {
    version: '1.4.37', date: '2026-11-28', headline: 'Assumir o controle das ventoinhas',
    groups: [
      { title: 'Ventoinhas', icon: 'chip', items: [
        'A tela Ventoinhas só aponta outro programa quando ele de fato mudou uma ventoinha. Antes, o aviso aparecia só porque o programa estava aberto.',
        'O aviso virou uma linha pequena, com o nome do programa e o que fazer. O CleanCode reconhece programas de várias marcas, como ASUS, MSI, Gigabyte, Corsair, NZXT, Lian Li e Fan Control.',
        'Com o Armoury Crate da ASUS, o botão Assumir o controle para só o serviço de ventoinhas dele, com a sua permissão. O RGB e o resto do Armoury Crate continuam funcionando, e o botão Devolver desfaz a mudança.',
        'O menu mostra um triângulo vermelho com exclamação ao lado das telas que pedem uma ação, como ventoinhas brigando com outro programa, uma varredura do hardware para refazer, itens do registro para reparar ou lixo encontrado para limpar. O motivo aparece quando você para o mouse em cima.',
        'O convite para identificar as ventoinhas virou uma linha discreta na tela Ventoinhas.',
      ] },
    ],
  },
  {
    version: '1.4.36', date: '2026-11-28', headline: 'Sensores e ventoinhas mais estáveis',
    groups: [
      { title: 'Ventoinhas', icon: 'chip', items: [
        'A temperatura do processador não fica mais parada num valor antigo. Quando uma leitura demora, por exemplo com outro monitor de hardware aberto, a peça volta a ser lida assim que a leitura termina, e o app não mostra o valor velho nesse meio-tempo.',
        'As ventoinhas não são mais recusadas por causa de uma leitura parada, e uma curva não fica presa num valor alto por causa de uma temperatura antiga. Depois de uma recusa, o CleanCode tenta controlar a ventoinha de novo em 3 minutos.',
        'A tela Ventoinhas avisa quando o Armoury Crate da ASUS ou o L-Connect da Lian Li estão abertos, porque eles também controlam as ventoinhas, e explica o que ajustar neles.',
      ] },
    ],
  },
  {
    version: '1.4.35', date: '2026-11-27', headline: 'Tela Ventoinhas e widget sem travar',
    groups: [
      { title: 'Desempenho', icon: 'chip', items: [
        'A tela Ventoinhas rola sem travar. A bomba 3D não redesenha mais as pás a cada quadro, e as placas e as ventoinhas animadas desenham no máximo 60 quadros por segundo, então sobra tempo para a rolagem em monitores de 144 Hz ou mais.',
        'O widget abre sem travar, mesmo com a tela Ventoinhas aberta. Enquanto o widget fica aberto, a janela principal pausa as animações que ficam atrás dele.',
        'Abrir o widget não lê mais todos os detalhes de uma vez. Eles são lidos um de cada vez, logo depois que o app abre, e cada detalhe se atualiza enquanto está aberto.',
      ] },
    ],
  },
  {
    version: '1.4.34', date: '2026-11-27', headline: 'Sem brilho verde embaixo do widget',
    groups: [
      { title: 'Widget', icon: 'chip', items: [
        'O widget não tem mais o brilho da cor de destaque na parte de baixo. Assim, nenhuma borda fica verde.',
      ] },
    ],
  },
  {
    version: '1.4.33', date: '2026-11-27', headline: 'Bordas neutras no widget',
    groups: [
      { title: 'Widget', icon: 'chip', items: [
        'As bordas do widget, dos detalhes e dos cartões agora são de um cinza claro bem fraco, igual em todos os lados, sem o verde da cor de destaque. O cartão selecionado também perdeu a borda colorida.',
      ] },
    ],
  },
  {
    version: '1.4.32', date: '2026-11-27', headline: 'Ajustes no widget',
    groups: [
      { title: 'Widget', icon: 'chip', items: [
        'Os detalhes longos do widget, como o da placa de vídeo, agora rolam por dentro. Antes, o fim do detalhe ficava cortado.',
        'A placa de vídeo do widget aparece com as mesmas partículas de ondas da tela Ventoinhas atrás dela.',
        'No detalhe de cada ventoinha, as três ventoinhas ficaram maiores e ocupam quase toda a largura.',
        'O detalhe da placa de vídeo mostra todas as telas conectadas, cada uma com a resolução, a taxa de atualização e qual é a principal. Antes, duas telas apareciam como uma.',
      ] },
    ],
  },
  {
    version: '1.4.31', date: '2026-11-27', headline: 'Widget redesenhado, com ventoinhas',
    groups: [
      { title: 'Widget', icon: 'chip', items: [
        'O widget da bandeja ficou mais largo e mais baixo. Os cartões das métricas aparecem em três colunas, com todas as informações numa linha só, e os textos que não cabem deslizam devagar para o lado.',
        'O widget agora mostra as ventoinhas ligadas. A placa de vídeo aparece grande, em 3D, com o RPM, o modo e a força ao lado, e cada outra ventoinha ganha um cartão próprio com o desenho girando.',
        'Cada ventoinha abre o próprio detalhe, com o RPM, a temperatura que guia a ventoinha, o histórico da velocidade e a curva com a temperatura de agora.',
        'Os detalhes do disco, da memória, da rede, do processador e da placa de vídeo foram redesenhados. O disco mostra um tanque de partículas que enche até o espaço usado e o mapa do armazenamento, a memória mostra um pente de RAM aceso, e a rede tem um velocímetro para o teste de velocidade.',
        'O widget abre mais rápido e sem piscar. Ele já fica pronto quando o app inicia, e os detalhes de todos os cartões são carregados antes do clique.',
      ] },
    ],
  },
  {
    version: '1.4.30', date: '2026-11-27', headline: 'Ventoinhas 3D nas placas de vídeo',
    groups: [
      { title: 'Ventoinhas', icon: 'chip', items: [
        'As ventoinhas das placas de vídeo agora são modelos 3D, com as pás, o miolo, o dissipador e os canos de calor de cada modelo. Só as pás giram, e o dissipador fica parado atrás delas.',
        'Em rotação alta, as pás viram um borrão de movimento, como numa ventoinha de verdade. Nas ventoinhas com muitas pás, o giro continua visível.',
        'A RX 570 e a RX 580 2048SP mostram a segunda ventoinha girando.',
      ] },
    ],
  },
  {
    version: '1.4.29', date: '2026-11-26', headline: 'Cartões das ventoinhas sem piscar',
    groups: [
      { title: 'Ventoinhas', icon: 'chip', items: [
        'Nos cartões da tela Ventoinhas, o texto Aplicando não fica mais aparecendo e sumindo. O cartão mostra o desenho do modo o tempo todo.',
      ] },
    ],
  },
  {
    version: '1.4.28', date: '2026-11-26', headline: 'Jogos no mapa e no Desinstalador',
    groups: [
      { title: 'Visão geral', icon: 'panel', items: [
        'O mapa do armazenamento ganhou a categoria Jogos. Cada jogo conta uma vez só e sai de Aplicativos, Documentos, Downloads e das outras categorias.',
        'O botão de Downloads no mapa abre a pasta Downloads na árvore do Explorador.',
        'No cartão do disco selecionado, os números de espaço ficam um embaixo do outro quando a janela é estreita, sem quebrar linha.',
        'Os nomes das categorias do mapa não são mais cortados.',
      ] },
      { title: 'Desinstalador', icon: 'wrench', items: [
        'O Desinstalador ganhou o filtro Jogos, e o botão Ver jogos do mapa abre o Desinstalador já filtrado.',
        'O CleanCode encontra jogos em qualquer pasta dos discos, como ports, recomps, pastas com romfs e exefs e jogos instalados sem loja.',
        'Um jogo sem desinstalador vai para a Lixeira com a pasta inteira, depois que você confirma. Você consegue recuperar o jogo até esvaziar a Lixeira.',
      ] },
    ],
  },
  {
    version: '1.4.27', date: '2026-11-25', headline: 'Atualização no Windows igual à do Mac',
    groups: [
      { title: 'Atualizações', icon: 'download', items: [
        'No Windows, a janela de instalação da atualização agora tem o mesmo desenho do popup do app e abre no mesmo lugar dele. Antes, uma segunda janela, com outro visual, aparecia por cima do popup.',
      ] },
    ],
  },
  {
    version: '1.4.26', date: '2026-11-25', headline: 'Curva da ventoinha sem espera ao trocar de modo',
    groups: [
      { title: 'Ventoinhas', icon: 'chip', items: [
        'Quando você troca de modo ou de curva, a ventoinha vai na hora para a velocidade nova. Antes, a curva descia devagar e levava até 33 segundos para chegar ao valor certo.',
      ] },
    ],
  },
  {
    version: '1.4.25', date: '2026-11-25', headline: 'Varredura automática e ventoinhas na rotação real',
    groups: [
      { title: 'Ventoinhas', icon: 'chip', items: [
        'Nas placas de vídeo AMD, o 0% agora devolve a curva original da placa e liga o Zero RPM. Assim, a ventoinha fica parada enquanto a placa está fria.',
        'As ventoinhas da placa de vídeo giram na rotação real, com o borrão de movimento que uma câmera mostraria.',
        'Os cartões das ventoinhas mostram o modo com um desenho animado: um robô para o Automático, uma linha reta para a Velocidade fixa e uma onda para a Curva.',
        'O cartão da placa de vídeo fica da mesma altura dos outros cartões da linha.',
      ] },
      { title: 'Monitor de hardware', icon: 'panel', items: [
        'Depois de uma atualização, o CleanCode refaz a varredura de hardware sozinho, se você já tinha feito antes. O Windows pede a sua permissão uma vez.',
        'Um botão no Monitor de hardware mostra se a varredura foi feita, se ela teve erros ou se ainda falta fazer. Um clique no botão refaz a varredura.',
      ] },
      { title: 'Análise de disco', icon: 'wrench', items: [
        'O disco em 3D da Visão geral não é mais cortado quando a câmera se move.',
      ] },
    ],
  },
  {
    version: '1.4.24', date: '2026-11-25', headline: 'Ventoinhas com fotos, 3D e textos mais curtos',
    groups: [
      { title: 'Ventoinhas', icon: 'chip', items: [
        'A placa de vídeo aparece com a foto do modelo, e as ventoinhas dela giram na rotação da placa. A TechPowerUp cedeu as fotos.',
        'As ventoinhas da placa-mãe aparecem desenhadas, com LEDs que acendem quando elas giram. A saída marcada como bomba mostra uma bomba de water cooler em 3D.',
        'Nas placas de vídeo AMD, o 0% agora liga o Zero RPM, então a ventoinha para enquanto a placa está fria.',
        'Os controles de cada ventoinha ficam num bloco com abas, e a curva ficou mais baixa.',
      ] },
      { title: 'Análise de disco', icon: 'wrench', items: [
        'A tela Discos saiu. O botão + abre uma aba nova e mostra a lista de discos para você escolher.',
        'Na Visão geral, o disco da aba aberta aparece grande, em 3D, com a tag Selecionado.',
      ] },
      { title: 'Aparência', icon: 'sparkles', items: [
        'Os textos do app ficaram mais curtos e diretos.',
        'A janela não fica menor que 1280 por 720 pixels.',
      ] },
    ],
  },
  {
    version: '1.4.23', date: '2026-11-25', headline: 'Tela Discos e abas independentes',
    groups: [
      { title: 'Análise de disco', icon: 'wrench', items: [
        'A tela nova Discos mostra todos os discos do computador. Nela, você escolhe o disco que a aba aberta vai analisar.',
        'Agora cada aba do topo tem a própria análise. O botão + abre uma aba nova, e as telas de Análise de disco mostram o disco da aba que está aberta.',
        'A Visão geral, a Manutenção e o Hardware continuam iguais em todas as abas.',
      ] },
    ],
  },
  {
    version: '1.4.22', date: '2026-11-25', headline: 'Ventoinha da placa de vídeo AMD',
    groups: [
      { title: 'Ventoinhas', icon: 'chip', items: [
        'No Windows, o CleanCode agora controla a ventoinha das placas de vídeo AMD, pelo driver da própria AMD. Você usa a velocidade fixa, a curva e o botão Testar, como nas ventoinhas da placa-mãe.',
        'Quando você volta a placa de vídeo para Automático, ou fecha o CleanCode, a curva de ventoinha e o Zero RPM do driver voltam exatamente ao que eram. Os seus ajustes de desempenho no AMD Software não mudam.',
        'As placas de vídeo NVIDIA e Intel continuam só com a leitura da velocidade, com o selo Em breve.',
      ] },
      { title: 'Painel', icon: 'panel', items: [
        'No painel da bandeja, um valor comprido não fica mais por cima do título do cartão. Agora ele desce para a linha de baixo.',
      ] },
    ],
  },
  {
    version: '1.4.21', date: '2026-11-25', headline: 'Assistente para identificar as ventoinhas',
    groups: [
      { title: 'Ventoinhas', icon: 'chip', items: [
        'O assistente Identificar as ventoinhas acelera uma ventoinha por vez e pergunta onde ela fica. No final, cada saída ganha um nome, como Cooler do processador ou Gabinete, frente.',
        'Agora o CleanCode também confere o RPM. Se a placa aceita o comando, mas a ventoinha não muda de velocidade, o CleanCode devolve a ventoinha ao modo automático e mostra Não responde.',
        'O guia Quando uma ventoinha não obedece explica as causas mais comuns, como ventoinhas num hub de outra marca, e mostra como resolver cada uma.',
      ] },
    ],
  },
  {
    version: '1.4.20', date: '2026-11-24', headline: 'Ventoinhas com tela nova e controle mais seguro',
    groups: [
      { title: 'Ventoinhas', icon: 'chip', items: [
        'A tela Ventoinhas ganhou um visual novo, com cartões menores e um painel para a ventoinha que você escolher. A curva agora aceita pontos novos e mostra a faixa de proteção.',
        'Depois de cada comando, o CleanCode confere o valor que a placa informa. Se a placa não obedecer, o CleanCode devolve a ventoinha ao modo automático e avisa na tela.',
        'Você pode marcar uma saída como bomba do water cooler. Assim, o CleanCode nunca deixa a bomba abaixo de 60%.',
        'O controle da ventoinha da placa de vídeo chega numa próxima versão. Por enquanto, a tela só mostra a velocidade dela.',
      ] },
    ],
  },
  {
    version: '1.4.19', date: '2026-11-24', headline: 'Controle das ventoinhas no Windows',
    groups: [
      { title: 'Ventoinhas', icon: 'chip', items: [
        'No Windows, a tela nova Ventoinhas, no grupo Hardware, deixa você escolher a velocidade de cada ventoinha da placa-mãe e da placa de vídeo. Você pode usar uma velocidade fixa ou uma curva que acompanha a temperatura.',
        'Se o processador ou a placa de vídeo chegar a 90 °C, o CleanCode coloca as ventoinhas controladas em 100%. Quando você fecha o CleanCode, cada ventoinha volta ao modo automático da placa.',
        'O botão Testar muda a velocidade de uma ventoinha por alguns segundos e mostra se ela obedeceu ao comando.',
        'O controle usa o monitoramento avançado. Depois de atualizar, ative o monitoramento avançado de novo, porque o programa dos sensores mudou.',
      ] },
    ],
  },
  {
    version: '1.4.18', date: '2026-11-24', headline: 'Sensores do Windows com leitura completa',
    groups: [
      { title: 'Monitor de hardware', icon: 'chip', items: [
        'No Windows, o Monitor de hardware voltou a mostrar todos os sensores. O nome de alguns pentes de memória vinha com caracteres inválidos, e isso fazia o app descartar a leitura inteira.',
        'O relatório para o GitHub agora inclui os dois registros do programa dos sensores e o erro de leitura, quando ele acontece.',
      ] },
    ],
  },
  {
    version: '1.4.17', date: '2026-11-24', headline: 'Processador e memória de volta nos sensores do Windows',
    groups: [
      { title: 'Monitor de hardware', icon: 'chip', items: [
        'No Windows, o processador e a memória voltaram a aparecer no Monitor de hardware. Na versão 1.4.15, duas cópias do programa dos sensores abriam ao mesmo tempo, e uma achava que a outra tinha caído.',
        'Agora uma peça só fica de fora depois de cair duas vezes seguidas. Ao mapear os sensores de novo, o CleanCode também apaga os registros de quedas antigos.',
      ] },
    ],
  },
  {
    version: '1.4.16', date: '2026-11-24', headline: 'Varreduras voltam a funcionar',
    groups: [
      { title: 'Correções', icon: 'wrench', items: [
        'As varreduras voltaram a funcionar. Desde a versão 1.4.12, a análise de disco, a limpeza, os acúmulos e os dados de apps paravam logo no início no app instalado.',
      ] },
    ],
  },
  {
    version: '1.4.15', date: '2026-11-24', headline: 'Sensores do Windows voltam a funcionar em PCs Intel',
    groups: [
      { title: 'Monitor de hardware', icon: 'chip', items: [
        'No Windows, os sensores do processador, da placa-mãe, da memória e da energia voltaram a aparecer em PCs Intel. Desde a versão 1.4.12, o programa que lê os sensores fechava antes da primeira leitura nesses PCs.',
        'Agora o programa abre todas as peças antes de começar a ler. Se uma peça travar, só ela fica de fora, e as outras continuam com leitura.',
        'Se os sensores avançados pararem de responder, o popup de ativação aparece de novo, em vez de deixar a tela vazia.',
        'Quando você abre o Monitor de hardware e os sensores avançados não estão ativos, um popup oferece a ativação. Ele mostra cada etapa da instalação e fecha sozinho no fim.',
        'Depois de ativar, o popup confere se o processador, a placa de vídeo, a memória, a placa-mãe, os discos e a energia entregaram leituras.',
        'Se a leitura de alguma peça falhar, você pode enviar um relatório para o GitHub com um clique. O relatório não leva o seu nome de usuário nem o nome do computador.',
      ] },
    ],
  },
  {
    version: '1.4.14', date: '2026-11-24', headline: 'Cor de destaque branca',
    groups: [
      { title: 'Aparência', icon: 'sparkles', items: [
        'Nas Configurações, você pode escolher a nova cor de destaque Branco.',
        'No tema escuro, os destaques ficam brancos, e o texto e os ícones sobre eles ficam pretos. A bolinha das chaves também fica preta.',
        'No tema claro, os destaques ficam pretos, sem o brilho no fundo e sem o brilho na borda das caixas.',
      ] },
    ],
  },
  {
    version: '1.4.13', date: '2026-11-24', headline: 'Atualização no Windows instala até o fim e reabre o app',
    groups: [
      { title: 'Atualizações', icon: 'download', items: [
        'No Windows, o botão Atualizar agora instala a versão nova até o fim. Antes, o app fechava, mas a instalação parava no meio e o CleanCode não abria de novo.',
        'A janela de instalação mostra as mesmas etapas do popup. Quando a instalação termina, ela abre o CleanCode na versão nova.',
        'A instalação que acontece quando você fecha o app com uma atualização baixada também foi corrigida.',
      ] },
    ],
  },
  {
    version: '1.4.12', date: '2026-11-24', headline: 'App em três idiomas, menu lateral novo e PCs AMD e Intel em 3D',
    groups: [
      { title: 'Idiomas', icon: 'globe', items: [
        'O CleanCode agora funciona em português, inglês e espanhol, de acordo com o idioma do computador.',
        'Se o idioma do computador não for português nem espanhol, o app usa o inglês. Você também pode escolher o idioma em Configurações.',
        'Os textos do app foram reescritos em frases completas e mais fáceis de entender.',
      ] },
      { title: 'Menu lateral', icon: 'panel', items: [
        'A barra de rolagem do menu agora fica do lado de fora, à direita, e só aparece com o mouse sobre o menu.',
        'Com o menu recolhido, ele abre por cima da tela enquanto o mouse estiver sobre ele e fecha quando o mouse sai.',
        'O menu desliza ao abrir e ao fechar, e, no menu recolhido, cada grupo fica separado por uma linha.',
      ] },
      { title: 'Monitor de hardware', icon: 'chip', items: [
        'Os processadores AMD aparecem em 3D no formato AM5, inclusive no soquete da placa-mãe.',
        'Os desktops com AMD ganharam uma placa-mãe preta de linha gamer. Os desktops com Intel ganharam uma placa-mãe branca e um gabinete branco com vidro escuro e uma tela no canto.',
        'Todos os LEDs dos modelos 3D seguem a cor de destaque.',
        'No Windows, quando o processador não informa a temperatura, o app explica o motivo em vez de mostrar 0 °C. Além disso, uma peça que trava não derruba mais as outras leituras.',
      ] },
    ],
  },
  {
    version: '1.4.11', date: '2026-11-24', headline: 'Popup de atualização com novidades e instalação acompanhada',
    groups: [
      { title: 'Atualizações', icon: 'download', items: [
        'Quando sai uma versão nova, um popup no centro da tela mostra as novidades e o botão Atualizar agora.',
        'Ao atualizar, você acompanha o download e cada etapa da instalação; o CleanCode só reinicia quando tudo terminou.',
        'Se preferir atualizar depois, ele continua instalando sozinho ao fechar a janela.',
      ] },
    ],
  },
  {
    version: '1.4.10', date: '2026-11-24', headline: 'Atualizações aparecem poucos minutos depois de saírem',
    groups: [
      { title: 'Atualizações', icon: 'download', items: [
        'O CleanCode procura versão nova a cada 3 minutos (antes eram 30) e também ao acordar o computador, ao abrir a janela e ao abrir o painel. O aviso aparece uma vez por versão.',
      ] },
    ],
  },
  {
    version: '1.4.9', date: '2026-11-24', headline: 'Notebook Windows renovado no Monitor de hardware',
    groups: [
      { title: 'Monitor de hardware', icon: 'chip', items: [
        'O notebook Windows ganhou corpo de alumínio grafite, tela de bordas finas com câmera, teclado iluminado na cor de destaque, leitor de digital, ventilação e portas de verdade.',
        'A tela mostra um wallpaper novo de ondas de luz e uma barra de tarefas com relógio e ícones.',
      ] },
    ],
  },
  {
    version: '1.4.8', date: '2026-11-24', headline: 'Processador certo na placa-mãe do desktop',
    groups: [
      { title: 'Monitor de hardware', icon: 'chip', items: [
        'A placa-mãe do desktop agora mostra no soquete o mesmo processador da aba Processador, com o nome do seu processador gravado, tanto sozinha quanto dentro do gabinete.',
      ] },
    ],
  },
  {
    version: '1.4.7', date: '2026-11-24', headline: 'Dossiê de cada programa, mapa do armazenamento e visual novo',
    groups: [
      { title: 'Programas', icon: 'sparkles', items: [
        'Dossiê de cada programa e jogo: quem criou, licença, lançamento, versão mais recente, assinatura, permissões, tecnologias e as pastas de dados que ele deixa no seu perfil.',
        'Instalados recentemente na Visão geral e no Desinstalador, com atalho para abrir a pasta na árvore. A notificação de app instalado abre o dossiê dele.',
        'Os apps aparecem com o ícone de verdade, maior e sem caixa.',
      ] },
      { title: 'Navegação', icon: 'panel', items: [
        'Voltar e avançar entre as telas e entre as pastas do Explorador, com os botões laterais do mouse, o teclado, o gesto do trackpad ou as setas no topo.',
        'Menu lateral flutuante, brilho na cor de destaque no topo e as telas centralizadas.',
      ] },
      { title: 'Visão geral', icon: 'download', items: [
        'Mapa do armazenamento: mostra o que ocupa o disco (apps, documentos, downloads, caches, desenvolvimento…) com o atalho certo para cada parte.',
      ] },
      { title: 'Monitor de hardware', icon: 'chip', items: [
        '3D mais fosco e sem serrilhado, solto da moldura, com circuito animado ao fundo e câmera que passeia sozinha, com aproximações nas partes de cada peça.',
        'MacBook com tela, Dock e barra de menu, e a tampa abrindo e fechando. Energia do notebook/Mac com um modelo novo.',
      ] },
    ],
  },
  {
    version: '1.4.6', date: '2026-11-23', headline: 'Temperatura certa dos SSDs e passo a passo do Acesso Total ao Disco',
    groups: [
      { title: 'Windows', icon: 'chip', items: [
        'SSDs NVMe: a temperatura mostrada agora é a leitura real. Antes podia aparecer o limite de fábrica do SSD (acima de 100 °C) como se fosse a temperatura.',
        'Dois SSDs iguais não misturam mais os sensores, e a saúde do NVMe passou a ser calculada certo.',
      ] },
      { title: 'Mac', icon: 'panel', items: [
        'O assistente de Acesso Total ao Disco mostra os seis passos do macOS, incluindo os avisos "Ignorar Proteções do Sistema" e os três OK do alerta vermelho, com o caminho do app já copiado para o +.',
      ] },
    ],
  },
  {
    version: '1.4.5', date: '2026-11-23', headline: 'Acesso Total ao Disco pelo botão +',
    groups: [
      { title: 'Mac', icon: 'panel', items: [
        'O assistente agora copia o caminho do app: no + da lista do Acesso Total ao Disco, aperte ⌘⇧G, cole e clique em Abrir. Também abre o CleanCode selecionado no Finder para arrastar de lá.',
      ] },
    ],
  },
  {
    version: '1.4.4', date: '2026-11-23', headline: 'Painel instantâneo e temperatura real da CPU',
    groups: [
      { title: 'Painel', icon: 'panel', items: [
        'O painel da barra de menus / bandeja abre com os números na hora, sem ficar carregando.',
      ] },
      { title: 'Windows', icon: 'chip', items: [
        'A temperatura do processador agora vem do sensor real (a mesma fonte do AIDA64), com o monitoramento avançado ativo. Antes aparecia a zona térmica da placa, quase sempre fixa em 28 °C.',
      ] },
    ],
  },
  {
    version: '1.4.3', date: '2026-11-23', headline: 'Assistente de Acesso Total ao Disco mais claro',
    groups: [
      { title: 'Mac', icon: 'panel', items: [
        'A janelinha para arrastar o CleanCode até o Acesso Total ao Disco agora mostra o ícone, está maior e indica cada passo.',
        'No macOS 27, os Ajustes abrem em Privacidade e Segurança, porque a Apple não permite abrir direto no item. Depois, clique em Acesso Total ao Disco.',
      ] },
    ],
  },
  {
    version: '1.4.2', date: '2026-11-23', headline: 'Liberar memória com um clique',
    groups: [
      { title: 'Memória', icon: 'wrench', items: [
        'Liberar direto no quadrado da Memória do painel, sem abrir o detalhe, mostrando quanto ficou livre.',
        'Windows: Liberar memória também em Desempenho › Manutenção.',
      ] },
    ],
  },
  {
    version: '1.4.1', date: '2026-11-23', headline: 'AppData, liberar memória e permissões que não se perdem',
    groups: [
      { title: 'Nova tela: AppData', icon: 'sparkles', items: [
        'Veja quanto cada programa guarda em AppData (no Mac, em Dados de apps) e limpe só o que é seguro: caches, logs e versões antigas deixadas por atualizações.',
        'Sobras de programas já desinstalados aparecem separadas e podem ir para a Lixeira.',
      ] },
      { title: 'Memória e limpeza', icon: 'wrench', items: [
        'Botão Liberar memória no painel, na aba Memória e no menu do ícone.',
        'A limpeza de temporários agora encontra muito mais: pastas com algum arquivo recente não escondem mais o que está parado. No Windows, há também um modo agressivo.',
      ] },
      { title: 'Modo Jogo', icon: 'gamepad', items: [
        'Adicione pastas de jogos instalados fora da Steam, Epic e GOG.',
      ] },
      { title: 'Correções', icon: 'panel', items: [
        'Windows: o monitoramento avançado não abre mais uma janela de CMD, e o driver de sensores instala sem janelas. Se você já tinha ativado, ative de novo uma vez.',
        'Mac: o Acesso Total ao Disco continua valendo depois das próximas atualizações (pode ser pedido uma última vez), com um assistente que guia a liberação.',
      ] },
    ],
  },
  {
    version: '1.4.0', date: '2026-11-23', headline: 'Monitor de hardware em 3D, nível AIDA64',
    groups: [
      { title: 'Modelos 3D de verdade', icon: 'chip', items: [
        'Placa de vídeo, processador, memória RAM, placa-mãe, SSD e energia em 3D com luz, reflexos e LEDs neon (three.js).',
        'A visão geral mostra o seu computador: PC em gabinete de vidro com water cooler, MacBook ou notebook Windows.',
        'Cada máquina com as peças certas: no Mac, o chip com CPU, GPU e memória unificada e a placa lógica do MacBook; no notebook, processador soldado, memória SO-DIMM ou soldada e placa de notebook.',
        'Fundo tecnológico com grade neon e partículas.',
        'Ventoinhas giram com o uso, os LEDs acompanham a cor de destaque, a RAM aparece nos slots e o water cooler mostra a temperatura.',
      ] },
      { title: 'Monitoramento completo', icon: 'sparkles', items: [
        'Cada componente com tabela de sensores: valor atual, mínimo, máximo, média e minigráfico.',
        'Windows: LibreHardwareMonitor integrado. Ative o monitoramento avançado para ler temperatura e frequência por núcleo, tensões, ventoinhas da placa-mãe, consumo e SMART.',
        'Mac: frequência dos núcleos de eficiência e de desempenho, frequência e consumo da GPU, sem pedir senha.',
      ] },
      { title: 'Novas abas', icon: 'download', items: [
        'Armazenamento: cada disco com modelo, firmware, interface, saúde, temperatura, horas ligado, dados gravados e partições.',
        'Energia: fluxo animado da fonte (PC) ou da bateria (notebook), consumo, tensões e carregador.',
        'Sensores: mapa térmico de todos os componentes e exportação dos dados em CSV.',
      ] },
    ],
  },
  {
    version: '1.3.2', date: '2026-11-23', headline: 'Buscar atualização a qualquer momento',
    groups: [
      { title: 'Atualizações', icon: 'download', items: [
        'Botão no canto superior direito com a versão instalada: um clique busca atualização na hora.',
        'Cada sistema recebe a versão nova assim que o instalador dele fica pronto, sem esperar o do outro sistema.',
        'O app consulta duas fontes e usa sempre a versão mais nova encontrada.',
      ] },
    ],
  },
  {
    version: '1.3.1', date: '2026-11-23', headline: 'Tarefas que continuam, discos em destaque e sensores',
    groups: [
      { title: 'Tarefas em andamento', icon: 'sparkles', items: [
        'O que você inicia continua rodando ao trocar de tela: a página volta exatamente como estava, com o progresso ou o resultado.',
        'Um ponto verde no menu lateral mostra cada tela executando, e a central de atividades no topo lista tudo o que está em andamento.',
      ] },
      { title: 'Visão geral e análise', icon: 'download', items: [
        'Os discos ficam em destaque no topo da Visão geral, prontos para analisar.',
        'O botão + da barra superior abre um menu para escolher um disco ou uma pasta.',
        'Cuidados Inteligentes agora abre o grupo Manutenção.',
      ] },
      { title: 'Sensores', icon: 'chip', items: [
        'Windows: temperatura, ventoinha e potência de qualquer placa de vídeo (NVIDIA, AMD e Intel), sem precisar de administrador.',
        'Windows: temperatura de cada disco separado e das zonas térmicas do processador; quando faltar permissão, o app oferece reabrir como administrador.',
        'A aba Sensores mostra um medidor para cada sensor encontrado.',
      ] },
      { title: 'Visual', icon: 'panel', items: [
        'As telas iniciais de Manutenção ganharam objetos 3D animados, soltos na tela, que reagem ao mouse e aceleram durante a execução.',
        'A janela de novidades volta a aparecer depois de atualizar.',
      ] },
    ],
  },
  {
    version: '1.3.0', date: '2026-11-23', headline: 'Hardware, registro, navegadores e Modo Jogo',
    groups: [
      { title: 'Registro do Windows e Reparos do macOS', icon: 'wrench', items: [
        'Encontra entradas que apontam para programas e arquivos que não existem mais, como itens de inicialização, programas fantasmas, "Abrir com", o menu do botão direito, atalhos e serviços.',
        'Backup .reg automático antes de cada correção, com restauração na própria tela.',
        'Aviso em segundo plano quando um item quebrado novo aparece, e lista dos apps que travaram nos últimos dias.',
        'No Mac: preferências corrompidas, agentes de inicialização órfãos e reconstrução do menu "Abrir com".',
      ] },
      { title: 'Navegadores', icon: 'globe', items: [
        'Chrome, Edge, Brave, Opera, Opera GX, Vivaldi, Chromium, Firefox e Safari, cada perfil separado.',
        'Limpe cache e imagens, cache de GPU, histórico, histórico de downloads, cookies e dados de sites, sessões e preenchimento automático.',
        'A otimização compacta os bancos de dados internos do navegador. As senhas e os favoritos nunca são apagados.',
      ] },
      { title: 'Modo Jogo', icon: 'gamepad', items: [
        'Sessão de jogo que fecha apps pesados, libera memória e põe o sistema em desempenho máximo; ao encerrar, restaura tudo.',
        'Windows: plano de energia de alto desempenho, prioridade alta para o jogo, Modo de Jogo, gravação do Xbox e agendamento de GPU.',
        'Jogos da Steam, Epic e GOG detectados, e limpeza dos caches de shaders (DirectX, NVIDIA, AMD, Intel e Metal).',
      ] },
      { title: 'Monitor de hardware', icon: 'chip', items: [
        'Área nova com processador, placa de vídeo, memória RAM, placa-mãe, energia e sensores, com leituras ao vivo.',
        'Cenas 3D animadas: núcleos acendem com a carga, ventoinhas da GPU giram com o uso, pentes de RAM enchem e a energia corre pela placa.',
        'Ficha técnica completa: modelos, núcleos, frequência, cache, memória de vídeo, tipo e velocidade da RAM, BIOS/firmware, telas conectadas.',
      ] },
      { title: 'Painel da barra de menus', icon: 'panel', items: [
        'Novos cartões de GPU (uso, memória, temperatura, apps que mais usam) e Energia (consumo em watts, carregador, bateria).',
        'Detalhes de armazenamento, memória, bateria, CPU, rede e dispositivos com anéis e gráficos animados.',
        'O painel abre no canto da tela deslizando, sem piscar.',
      ] },
      { title: 'Downloads', icon: 'download', items: [
        'Instaladores separados: macOS Apple Silicon e Intel, e Windows x64.',
        'Atualizações menores e mais rápidas: cada computador baixa só a versão da própria arquitetura.',
      ] },
    ],
  },
];
