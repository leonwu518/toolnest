/* Social Security & Retirement: English copy
 *
 * The Chinese file is the source of truth for content; this is the English edition.
 * SEO title/desc are kept under 60 / 160 characters because the build fails otherwise.
 */

export const nav = {
  socialSecurity: 'Social Security & Retirement',
};

export const socialSecurityIndex = {
  name: 'Social Security & Retirement',
  h1: 'Social security and retirement calculators for China',
  tagline: 'Calculated against the 2025 rules, not against a rough guess',
  seoTitle: 'China Retirement Calculators: Age and Contribution Years',
  seoDesc:
    'Work out your statutory retirement age, the years you still need, and any medical insurance gap. Every policy figure shows its source.',
  lead:
    'Since January 2025 the statutory retirement age in China rises month by month according to your birth date, and the minimum contribution period starts climbing from 2030. The two changes overlap, which is why most people cannot work out when they can actually retire. These four tools separate the two calculations and show the policy text behind each number.',
  listTitle: 'Four calculators',
  listNote: 'Everything runs locally in your browser. Your birth date and contribution history are never uploaded.',
  plannedTitle: 'In preparation',
  plannedNote: 'Features whose policy parameters are not yet verified stay closed. They are listed, not calculated.',
  guidesTitle: 'Practical guides',
  guidesNote: 'How to file, what to bring, how to move your medical insurance record, and the details that cost people a wasted trip.',
  guidesCta: 'Read the guides',
  policyTitle: 'Where the policy figures come from',
  policyNote:
    'Every number on these pages carries its source: document number, article, a quotation of the original text, and the year it took effect. Anything without an official text is marked unverified and produces no number. Xiamen is currently the only city verified down to the regulation text; for everywhere else the page says so and points you to the local office instead of substituting another city\'s rule.',
  policyAsOf: 'Parameters checked as of',
  noRegion: 'Parameters for this region are not verified yet',
  crossTitle: 'Use alongside the finance calculators',
  crossNote: 'Post-retirement cash flow, deposit interest and mortgage balances live in the finance section.',
  crossCta: 'Open finance calculators',
  disclaimer:
    'This is a calculator, not a social insurance office. Results are derived from published policy text and are not an official determination. Your actual retirement approval, contribution-year assessment and medical insurance entitlement are decided by the social insurance and medical insurance offices where you are insured.',
};

const COMMON = {
  reset: 'Reset',
  copy: 'Copy result',
  copied: 'Copied',
  copyFail: 'Copy failed, please select manually',
  errBirth: 'Enter a valid birth year and month',
  errRange: 'Value out of range, please check',
  policyNote: 'Policy basis',
  asOf: 'as of',
  effectiveNote: 'Parameters checked',
  needRegion: 'Choose your region',
  regionMissing:
    'The policy parameters for this region have not been verified against an official text, so no calculation is offered. Please check with your local social insurance or medical insurance office.',
  learnMore: 'How it is calculated',
};

export const socialSecurity = {
  'retirement-age': {
    name: 'Statutory Retirement Age Calculator',
    h1: 'China statutory retirement age calculator',
    tagline: 'Your retirement age and date under the phased increase that started in 2025',
    seoTitle: 'China Retirement Age Calculator 2025: When Can You Retire?',
    seoDesc:
      'Enter your birth date and worker category to get your retirement age, expected retirement month, and how far you may retire earlier or later.',
    lead:
      'From 1 January 2025, men and women whose original retirement age was 55 rise by one month for every four months of birth date; women whose original age was 50 rise by one month for every two months. Over fifteen years the three groups reach 63, 58 and 55. How much you are delayed depends only on when you were born, not on when you started contributing.',
    ui: {
      ...COMMON,
      birthLabel: 'Date of birth',
      year: 'Year',
      month: 'Month',
      genderLabel: 'Sex',
      male: 'Male',
      female: 'Female',
      categoryLabel: 'Worker category',
      catEmployee: 'Employed (enterprise)',
      catFlexible: 'Flexible employment',
      catResident: 'Resident pension scheme',
      categoryHint: 'The resident scheme is not part of this reform. Both men and women draw it at 60.',
      originalLabel: 'Original statutory age category',
      original55: 'Management or technical post (originally 55)',
      original50: 'Production or operational post (originally 50)',
      originalHint:
        'For women the category follows the post: management and technical posts were 55, production posts were 50. For women in flexible employment the original age differs between localities, so confirm it with your local office first.',
      heroLabel: 'Statutory retirement age after the reform',
      kDate: 'Expected retirement month',
      kDelay: 'Delayed by',
      kOriginal: 'Age before the reform',
      kAgeWithMonths: 'To the month',
      flexTitle: 'Flexible retirement window',
      flexEarly: 'Earliest you may retire',
      flexLate: 'Latest you may retire',
      flexEarlyNote: 'Up to three years early, and never below your original statutory age',
      flexLateNote: 'Up to three years later, by agreement with your employer',
      flexNone: 'The resident scheme has no flexible retirement window',
      minTitle: 'Minimum contribution period for that year',
      minYearsUnit: 'years',
      minNote: 'Rises by six months each year from 2030 and stops at 20 years in 2039.',
      tableTitle: 'Year by year',
      tableYear: 'Retirement year',
      tableMin: 'Minimum contribution',
      tableNote:
        'The table is looked up by the year you actually retire. If you retire early, the applicable year is the earlier one, not the year of your statutory age.',
      specialTitle: 'Special trades and early retirement',
      specialNote:
        'Workers in state-listed special trades such as underground, high-altitude, high-temperature or particularly heavy manual work, and those working at high elevation, may apply for early retirement if they qualify. The trade list, year requirements and approval practice are set locally; this site does not judge eligibility.',
    },
    formulas: [
      {
        name: 'Delay in months',
        expr: 'k = floor(((birth year − start year) × 12 + birth month − 1) / step) + 1; delay = min(k, cap)',
        note:
          'The start year is the birth year of the first cohort to reach the old age in January 2025: 1965 for men, 1970 for women at 55, 1975 for women at 50. Step is 4 months with a 36-month cap for men and women at 55, and 2 months with a 60-month cap for women at 50.',
      },
      {
        name: 'Retirement month',
        expr: 'retirement month = birth month + original age + delay',
        note: 'You may file in the month you reach that age; payment usually starts the month after approval.',
      },
      {
        name: 'Floor for retiring early',
        expr: 'earliest = max(original age, reformed age − 3 years)',
        note:
          'Both conditions must hold at once: no more than three years early, and never below the original age. Someone whose reformed age is 61 still cannot go before 60, not 58.',
      },
    ],
    faqs: [
      {
        q: 'What determines how much I am delayed?',
        a: 'Only your birth date. From January 2025 the later you were born, the longer the delay, capped at 63 for men, 58 for women originally at 55, and 55 for women originally at 50. Men born January to April 1965 are delayed one month; men born from September 1976 retire at 63.',
      },
      {
        q: 'Can I choose to retire earlier?',
        a: 'Yes, on two conditions: you already meet the minimum contribution period, and retiring early does not take you below your original statutory age, by at most three years. You must give your employer three months written notice before the date you choose.',
      },
      {
        q: 'Does retiring later need my employer to agree?',
        a: 'Yes. The policy text says the employer and employee may agree to delay retirement by up to three years, and both sides should put the arrangement in writing one month in advance.',
      },
      {
        q: 'How is the retirement age calculated for flexible employment?',
        a: 'If you contribute to the employee pension scheme, the employee rules apply. But the original retirement age for women in flexible employment is applied differently across localities, sometimes 55 and sometimes 50. Confirm your category locally before using this calculator.',
      },
      {
        q: 'Does the resident pension scheme also rise?',
        a: 'No. This reform covers the employee pension scheme only. The resident scheme is still drawn at 60 for both men and women.',
      },
    ],
    disclaimer:
      'This is an estimate derived from policy text, not a retirement approval. Special trades, ill-health retirement, military transfer, and the original age category for women in flexible employment are handled differently between localities. Your actual retirement date is determined by the local human resources and social security office.',
  },

  'contribution-years': {
    name: 'Pension Contribution Years Calculator',
    h1: 'Pension contribution years calculator',
    tagline: 'How many years you have, how many you still need, and the month you reach the threshold',
    seoTitle: 'China Pension Contribution Years: How Many More Do You Need?',
    seoDesc:
      'Enter months contributed and any gaps to see your current total, the minimum for your retirement year, and when you reach it.',
    lead:
      'The minimum contribution period is not a fixed number. It is 15 years for anyone retiring in 2029 or earlier, then rises by six months a year from 2030 and reaches 20 years in 2039. So the answer to "how many more years do I need" depends on the year you retire.',
    ui: {
      ...COMMON,
      birthLabel: 'Date of birth',
      year: 'Year',
      month: 'Month',
      genderLabel: 'Sex',
      male: 'Male',
      female: 'Female',
      categoryLabel: 'Worker category',
      catEmployee: 'Employed (enterprise)',
      catFlexible: 'Flexible employment',
      originalLabel: 'Original statutory age category',
      original55: 'Management or technical post (originally 55)',
      original50: 'Production or operational post (originally 50)',
      paidTitle: 'What you have already paid',
      paidActual: 'Actual contributions',
      paidDeemed: 'Deemed contributions',
      unitYear: 'years',
      unitMonth: 'months',
      deemedHint:
        'Deemed years are continuous service recognised before the individual-account system began, and must be certified by the local office. If unsure, enter 0 rather than your total years of work: years worked are not the same as years contributed.',
      resumeLabel: 'Month you expect to resume contributing',
      resumeHint: 'Leave as is if you already meet the minimum',
      heroLabel: 'Your current contribution total',
      kActual: 'Actual',
      kDeemed: 'Deemed',
      kTotal: 'Total',
      kMin: 'Minimum for your retirement year',
      kGap: 'Still needed',
      kReach: 'Month you reach it',
      kRetire: 'Expected retirement',
      satisfied: 'You already meet the minimum',
      satisfiedNote:
        'Measured against the standard for your retirement year, you have enough. Contributing more still raises your pension, but it no longer decides whether you can draw one.',
      notEnoughAtRetire: 'Still short at retirement',
      notEnoughNote:
        'Under current policy, if you reach retirement age short of the minimum you may extend contributions until you qualify, pay a lump sum where the rules allow, or transfer to the resident scheme. People in flexible employment may not add years by paying retroactively.',
      planTitle: 'Comparison of resuming at different times',
      planIntro: 'The only variable between plans is the month you resume. Social insurance has no concept of paying twice; time is the only lever.',
      planCol: 'Plan',
      planStartCol: 'Resume from',
      planReachCol: 'Reaches threshold',
      planDeltaCol: 'Later than plan A',
      planA: 'Resume now',
      planB: 'Wait one year',
      planC: 'Wait three years',
      tableTitle: 'Minimum contribution by retirement year',
      tableYear: 'Retirement year',
      tableMin: 'Minimum contribution',
      tableNote: 'This table determines the shortfall, so the retirement year has to be settled first.',
    },
    formulas: [
      {
        name: 'Total contribution',
        expr: 'total = actual months + deemed months',
        note: 'Pension contribution months only. Whether years worked or military service count depends on whether they can be certified as deemed contributions.',
      },
      {
        name: 'Minimum for a retirement year',
        expr: 'up to 2029: 15 years; from 2030: min(20, 15 + (year − 2029) × 0.5)',
        note: 'Retiring in 2030 requires 15 years 6 months, 2031 requires 16, and so on to 20 years in 2039. Six months a year, ten steps.',
      },
      {
        name: 'Month you reach the threshold',
        expr: 'count months forward from the month you resume, skipping gap months, until the shortfall reaches zero',
        note: 'Gap months add no contribution, so they push the date back by exactly the number of months skipped.',
      },
    ],
    faqs: [
      {
        q: 'Can I stop once I hit the minimum?',
        a: 'Not if you are employed. As long as an employment relationship exists you are required to keep contributing. If you are in flexible employment you may stop, but a longer and larger contribution record produces a higher pension.',
      },
      {
        q: 'Do earlier years disappear if I stop contributing?',
        a: 'No. Contribution years accumulate, and the months and account balance from before a break are all retained. What a break does affect is continuous contribution, which is a separate concept used by residence permits, property eligibility and school admission.',
      },
      {
        q: 'What counts as deemed contribution?',
        a: 'Continuous service recognised before the individual-account system started locally, and service before the public-sector pension reform. It must be supported by your personnel file and certified by the local office, so confirm before entering it.',
      },
      {
        q: 'What if I am still short when I reach retirement age?',
        a: 'Three routes: extend contributions until you qualify and then draw monthly; pay a lump sum where local rules allow; or transfer to the resident scheme. Flexible employment contributors cannot add years by paying retroactively.',
      },
    ],
    disclaimer:
      'Contribution years are determined by the social insurance office record. This tool works from the months you enter and cannot verify whether that record is complete, for example whether transferred-in years have been recognised. Print your contribution statement before filing for retirement.',
  },

  'contribution-gap': {
    name: 'Contribution Gap Analysis',
    h1: 'Social insurance contribution gap analysis',
    tagline: 'How much a break pushes your date back, and which claims about back-payment are false',
    seoTitle: 'Contribution Gap Calculator: How Much Later Will You Retire?',
    seoDesc:
      'Enter a contribution gap to see how far it pushes back the date you reach the minimum, plus what to verify locally. No promise of back-payment.',
    lead:
      'Two myths cause most of the damage here: that a break wipes out earlier years, and that money can always buy the missing months back. The first is false. The second largely fails for people in flexible employment. This tool does two things only: it measures the delay, and it lists what you must verify yourself.',
    ui: {
      ...COMMON,
      regionLabel: 'Region of insurance',
      regionHint: 'The consequences of a break depend on local practice, so pick a region first',
      birthLabel: 'Date of birth',
      year: 'Year',
      month: 'Month',
      genderLabel: 'Sex',
      male: 'Male',
      female: 'Female',
      categoryLabel: 'Worker category',
      catEmployee: 'Employed (enterprise)',
      catFlexible: 'Flexible employment',
      originalLabel: 'Original statutory age category',
      original55: 'Management or technical post (originally 55)',
      original50: 'Production or operational post (originally 50)',
      paidActual: 'Contributions so far',
      unitMonth: 'months',
      gapTitle: 'Contribution gap',
      gapFrom: 'From',
      gapTo: 'To',
      gapHint: 'Enter gaps that have already happened. For future gaps, compare by changing the month you resume.',
      resumeLabel: 'Expected resumption',
      heroLabel: 'Delay caused by the gap',
      kGapLen: 'Total months not contributed',
      kTotal: 'Contributions so far',
      kMin: 'Minimum for your retirement year',
      kBase: 'Date if there were no gap',
      kActual: 'Date with the gap',
      kDelay: 'Delay',
      noGap: 'No gap entered, so there is no delay',
      impactTitle: 'Two sides of a contribution break',
      impactPension: 'Pension: counts cumulative months, does not reset',
      impactPensionText:
        'Months and account balance before and after a break all accumulate. A break of N months pushes the qualifying date back N months and does nothing else.',
      impactContinuous: 'Public services: counts continuous months, does break',
      impactContinuousText:
        'Residence permits, property eligibility and school admission often require continuous contributions. A break interrupts that record, and in some schemes back-paid months are not counted. This is a separate rule from the pension one and cannot be substituted for it.',
      impactMedical: 'Medical insurance: cover stops, with its own rules',
      impactMedicalText:
        'When employee medical insurance stops, pooled-fund cover ends from the following month. Whether there is a waiting period on rejoining, and how continuous cover is counted, varies by locality.',
      verifyTitle: 'Points to verify with your local office',
      verifyIntro: 'This site does not decide these, because the answer depends on your situation and local practice.',
      v1: 'Whether back-payment is possible: under current policy flexible employment contributors cannot add years by paying retroactively; where an employer failed to pay, the employer can be required to pay',
      v2: 'Whether deemed contribution years can be certified, which requires your personnel file',
      v3: 'Whether contributions made elsewhere have been transferred in; untransferred years do not count',
      v4: 'The waiting period and continuous-cover calculation after rejoining medical insurance',
      v5: 'What the local residence, property and school rules actually require, and whether they accept back-paid months',
      noPromiseTitle: 'What this site does not promise',
      noPromiseText:
        'It does not promise that a gap can be back-paid, that back-paid months will be counted, or that your entitlement is unaffected. Whether past months can be paid and whether they count is decided by the local office under local rules.',
      tableTitle: 'Effect of the gap on the qualifying date',
      tableCol: 'Scenario',
      tableReach: 'Qualifying month',
      tableNote: '"Without the gap" is a comparison baseline only. It does not mean those months can be recovered.',
    },
    formulas: [
      {
        name: 'Gap length',
        expr: 'gap months = Σ(end month − start month + 1), after merging overlaps',
        note: 'Overlapping or adjacent intervals are merged first, otherwise the months are deducted twice.',
      },
      {
        name: 'Delay',
        expr: 'delay = qualifying month with gap − qualifying month without gap = gap length',
        note: 'With the shortfall unchanged the two are identical. That is the arithmetic form of "a break does not reset, it only pushes back".',
      },
      {
        name: 'Qualifying month',
        expr: 'count forward from resumption, skipping gap months, until the shortfall reaches zero',
        note: 'If a gap overlaps the period after resumption it is skipped again, so the delay can exceed the historical gap.',
      },
    ],
    faqs: [
      {
        q: 'Do my earlier years still count after a break?',
        a: 'Yes. Contribution years accumulate and the account balance stays, earning annual interest. A break simply produces no new months.',
      },
      {
        q: 'Can I pay to fill the gap?',
        a: 'Not as a flexible employment contributor. Document 132 (2016) of the Ministry of Human Resources and Social Security and the Ministry of Finance states that urban self-employed businesses and flexible employment contributors may not add contribution years by paying retroactively. Where an employer failed to pay what it owed, that is a different situation and the employer can be required to pay.',
      },
      {
        q: 'Does a break affect medical insurance reimbursement?',
        a: 'Yes. Cover from the pooled fund ends the month after employee medical insurance stops. Whether it resumes immediately on rejoining, and whether there is a waiting period, varies locally.',
      },
      {
        q: 'Is "continuous contribution" for a residence permit the same as the pension total?',
        a: 'No. Pension entitlement counts cumulative years. Residence permits, property eligibility and school admission count continuous months. A break interrupts the continuous record but does not reduce the cumulative total.',
      },
    ],
    disclaimer:
      'This tool measures only the effect of a contribution gap on the date you reach the minimum. It does not determine whether back-payment is possible, whether it would be counted, or how your entitlement is affected. Those depend on your status, the reason for the gap and local rules.',
  },

  'medical-insurance': {
    name: 'Medical Insurance Retirement Years Calculator',
    h1: 'Medical insurance retirement years calculator',
    tagline: 'How many years of medical insurance you need before you can stop paying at retirement',
    seoTitle: 'Xiamen Medical Insurance Retirement Years Calculator',
    seoDesc:
      'See the medical insurance years required at retirement, what you have and what is missing. Xiamen is verified: 10 local years plus 25 for men, 20 for women.',
    lead:
      'The medical insurance requirement at retirement is a completely different rule from the pension minimum. The pension rule is national and rises with the retirement year; medical insurance is set by each pooling region, with its own year requirements and its own top-up rules. That is why this tool asks for a region first and refuses to calculate without one.',
    ui: {
      ...COMMON,
      regionLabel: 'Region of insurance',
      regionHint: 'Medical insurance is set per pooling region, so requirements differ between cities',
      regionTodo: 'Not verified',
      genderLabel: 'Sex',
      male: 'Male',
      female: 'Female',
      localLabel: 'Paid in this city',
      totalLabel: 'Total medical insurance years (including deemed)',
      unitYear: 'years',
      unitMonth: 'months',
      hintLocal:
        'Months actually paid into this city\'s employee medical insurance. Years transferred in count toward the total but not toward local actual payment.',
      hintTotal: 'Actual plus deemed contributions. Deemed years must be certified.',
      earlyLabel: 'Early retirement',
      earlyNo: 'No, retiring at the statutory age',
      earlyYes: 'Yes, already retired early under the rules',
      heroLabel: 'Medical insurance shortfall',
      kReqLocal: 'Required locally',
      kReqTotal: 'Required in total',
      kLocal: 'Paid locally',
      kTotal: 'Paid in total',
      kGap: 'Missing',
      kBlocker: 'Which condition binds',
      blockerTotal: 'Total contribution years',
      blockerLocal: 'Local actual payment years',
      blockerNone: 'Both conditions met',
      satisfied: 'Both conditions met',
      satisfiedNote:
        'After you reach the statutory age and file for medical insurance retirement, you stop paying while keeping cover. Filing is required: months before you file are not covered.',
      shortfallTitle: 'If you are short',
      shortfallText:
        'In Xiamen, if either the local actual years or the total years fall short when you file, you must make a one-off top-up. The base is 60% of the provincial average wage for the previous year, multiplied by the combined employer and employee rates. The payment goes entirely into the pooled fund and nothing into your personal account.',
      shortfallNote:
        'It is a one-off top-up, not continued monthly payment: once you reach the statutory age you can no longer contribute monthly as an employee.',
      earlyTitle: 'Early retirement',
      earlyText:
        'Xiamen provides that for retirement taken early under the rules the required years are reduced, but never below 15 years. The reduction formula is not published, so this site does not compute it.',
      compareTitle: 'Pension and medical insurance are not the same thing',
      comparePension: 'Pension',
      comparePensionText: 'One national rule; the minimum rises by six months a year from 2030 to 20 years; gaps cannot normally be back-paid.',
      compareMedical: 'Employee medical insurance',
      compareMedicalText: 'Set per pooling region, so requirements differ; a shortfall at retirement can be topped up in one payment.',
      compareNote:
        'The two that get confused most: a pension gap usually cannot be back-paid while a medical insurance shortfall can; and medical insurance adds a local-payment requirement on top of the total.',
      sourceTitle: 'Basis for this figure',
      tableTitle: 'Xiamen conditions',
      tableItem: 'Condition',
      tableValue: 'Requirement',
    },
    formulas: [
      {
        name: 'Medical insurance requirement (Xiamen)',
        expr: 'local actual ≥ 10 years AND total ≥ 25 years (men) or 20 years (women)',
        note: 'Both conditions must hold; it is not either/or. Years transferred in count toward the total but not toward local actual payment.',
      },
      {
        name: 'Shortfall',
        expr: 'shortfall = max(total required − total paid, local required − local paid)',
        note: 'The larger of the two, because both conditions must be satisfied.',
      },
      {
        name: 'Top-up base (Xiamen)',
        expr: 'base = provincial average wage of the previous year × 60%',
        note: 'Then multiplied by the combined contribution rates. This site does not compute the amount, because the average wage is republished each year.',
      },
    ],
    faqs: [
      {
        q: 'Can I stop paying once I have enough years?',
        a: 'Not while employed. If you have reached the statutory age and filed for medical insurance retirement, you stop paying and keep cover. Note that it takes effect on filing, not automatically at the age.',
      },
      {
        q: 'Do years paid in another city count?',
        a: 'They count toward the total but not toward local actual payment. You need to transfer the record into Xiamen before filing for retirement there. Duplicate months are not counted twice.',
      },
      {
        q: 'Can I keep paying monthly if I am short?',
        a: 'Not in Xiamen. Once you reach the statutory age you can no longer contribute monthly as an employee. You either top up in one payment or join the resident medical scheme.',
      },
      {
        q: 'Why is only Xiamen available?',
        a: 'Medical insurance is set per pooling region, so requirements, top-up rules and deemed-year recognition differ between cities. Only Xiamen has been verified against the regulation text here. Other cities are left uncalculated rather than filled in with another city\'s numbers.',
      },
    ],
    disclaimer:
      'Medical insurance retirement requirements follow the pooling region. Only Xiamen is currently verified against the regulation text on this site. Requirements, top-up rules and deemed-year recognition differ elsewhere, so check with the local medical insurance office. The top-up amount is not calculated because the provincial average wage changes annually.',
  },
};

export const guidesPage = {
  name: 'Practical guides',
  h1: 'Social security and retirement: how to actually get things done',
  tagline: 'Filing for retirement, moving a medical insurance record, and contributing as self-employed',
  seoTitle: 'China Retirement Guide: Filing, Transfers, Self-Employment',
  seoDesc:
    'How to file for retirement, which documents to bring, how to transfer a medical insurance record between cities, and how flexible employment contributions work.',
  lead:
    'Policy text is dry to read and unavoidable when you actually have to file something. These three sections turn the three most common tasks into steps you can follow, with where to go, what to bring, and when to start.',
  sections: [
    {
      id: 'retire-process',
      title: '1. Filing for retirement: when, where, and what to bring',
      paras: [
        'Filing for retirement is not one action but the point where three conditions finally hold at the same time: you have reached the statutory age, your pension contributions meet the minimum, and your contributions have been stopped. Miss any one and the application cannot proceed. The one that catches people is the second, because it is entirely possible to reach the age without having enough years.',
        'On timing, you or your employer should submit the pension application no later than the month you choose to retire. Payment usually starts the month after approval, and most localities do not pay arrears for months before you applied, so applying late costs money. Start gathering documents a month before the age, not in the birthday month.',
        'Documents are usually the signed benefit application form, the retirement-date application, your identity card and your social security card. If you are retiring early you need the written notice you gave your employer three months in advance; if you are delaying you need the written agreement with your employer. Form names differ slightly between localities.',
        'One step gets overlooked: stopping contributions. Pension contributions are due only up to the month you file. Employees are removed by the employer; self-employed contributors must stop the payment themselves. If deductions continue the month after retirement, the excess has to be refunded separately.',
        'Finally, pension retirement is not medical insurance retirement. They are filed separately. Medical insurance retirement must be filed and confirmed with the medical insurance office, and medical costs incurred before confirmation are not covered.',
      ],
    },
    {
      id: 'medical-transfer',
      title: '2. Moving a medical insurance record: when it is required and how',
      paras: [
        'Whether you need to transfer your medical insurance record when you change cities depends on where you will eventually retire. If you intend to take medical insurance retirement in Xiamen, years paid elsewhere must be transferred in before you file, otherwise they do not count toward the total.',
        'The precondition is that the old record is closed and a new one is open. In practice this is now done online through the national medical insurance service platform or the local app, without visiting either city. Once transferred, the personal account balance merges into the local account and the years accumulate.',
        'One rule is easy to miss: duplicate months are not counted twice. If you paid in two places in the same month, it counts as one month. Anyone already receiving retired-employee medical cover cannot transfer the record at all.',
        'There is also a timing window. If you transfer into Xiamen without a break, or with a break of no more than three months that you close by paying the missing months, the earlier period merges with the local record and the break still counts toward continuous cover. Beyond that window continuous cover restarts, and continuous cover affects reimbursement rates.',
      ],
    },
    {
      id: 'flexible-employment',
      title: '3. Flexible employment: joining, contribution base, and the trap',
      paras: [
        'Self-employed businesses without employees, part-time workers not covered by an employer, and other flexible employment contributors may join employee pension and medical insurance in their own name, paying the full amount themselves.',
        'The contribution base is chosen between a local floor and ceiling. In Fujian for 2025 the enterprise pension base runs from 4,043 to 22,607 yuan a month. A higher base means paying more now and receiving more later; there is no single correct choice.',
        'The trap to know about: flexible employment contributors may not add contribution years by paying retroactively. Document 132 of 2016 is explicit. A month not paid is permanently missing. This is entirely different from an employer that failed to pay what it owed, where the employer can be required to make it up.',
        'Starting date matters too. A first registration as a flexible employment contributor usually begins from the month of registration and cannot be backdated. Every month of delay is a month of contribution lost.',
        'And the retirement age: flexible employment contributors in the employee scheme follow employee rules, but the original age for women is applied differently between localities, sometimes 55 and sometimes 50. Confirm locally before planning around an assumed age.',
      ],
    },
  ],
  checkTitle: 'Check these four things before you go',
  checklist: [
    'Print your contribution statement and check that actual and deemed months are both complete',
    'Confirm that contributions made elsewhere have been transferred in; untransferred years do not count',
    'Confirm your original statutory age category, especially for women: management post or production post',
    'Remember that pension and medical insurance are two separate year counts and two separate filings',
  ],
  disclaimer:
    'This page describes procedure, not an official filing guide. Document lists, time limits and online entry points change with local government platforms. Check the latest requirements published by your local human resources and social security, and medical insurance, offices before filing.',
};
