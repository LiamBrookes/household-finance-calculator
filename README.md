# Household Finance Calculator

Split shared household expenses by income and see how much each person should transfer to the joint account. A negative transfer means the person has already paid more than their share.

## New in 1.9.0

- Switch between separate Household and Personal budgets, with the option to copy an existing profile into Personal.
- Follow running balances and explore advanced budget charts with income deductions and personal expense groups.
- Open Settings using the redesigned cog.

## New in 1.8.0

- Estimate what to set aside after moving from PAYE employment to sole trading in 2026–27. Enter P45 figures, payroll loan repayments, and expected trading profit for the tax year.
- View live pie and bar charts for the household or an individual, including shared bills, personal expenses, planned savings and remaining income.

## New in 1.7.0

- Track personal expenses by person, with optional payment accounts and payment days. Sort by account, day or cost, see account subtotals and round the monthly personal expense total if needed.
- See take-home income, shared and personal expenses, planned savings and what is left each month. Percentage savings can use income after both types of expense.
- Choose a household currency and font in Settings. The People section has aligned columns and clearer spacing around the share controls.

## New in 1.6.0

- Estimate sole-trader income from annual taxable profit or a day rate and allowable expenses. Enter billable days annually or per working month and see the average over the year.
- Estimate the HMRC reserve for Income Tax, Class 4 National Insurance and student or postgraduate loan repayments. Include a relief-at-source pension and use either the estimated monthly income or a fixed household budget amount.
- See what each person has left after their share of bills and planned savings. The in-app version history now includes GitHub push dates.

## New in 1.5.0

- Add or edit people in a profile pop-up. Enter monthly take-home pay directly or estimate it from a UK salary using 2026–27 tax and National Insurance rates, workplace pension contributions, and student and postgraduate loan repayments.
- Keep exact pence or round monthly income up, down, or to the nearest £1, £10 or £100 for household calculations. Use undo and redo while editing a profile or after saving it.
- Adjust text size and choose whether whole-pound amounts always display pence. Export a household backup and preview its contents before restoring.
- Choose whether monthly savings top-ups occur before or after interest is credited in the projection.

## New in 1.4.0

- **Savings accounts.** Track multiple named accounts per person and joint accounts. The savings bar shows each owner’s combined balance and percentage.
- **Contribution plans.** Split a savings target by income, set a percentage per person before or after their share of expenses, or enter a flat monthly amount per person. Target and percentage plans support exact pence or rounding down, up or to the nearest £1, £10 or £100.
- **Monthly projections.** See cumulative contributions and balances through the target month, including any surplus or shortfall. Percentage and flat plans each remember a separate end month and initially show 12 months. Enable interest at an editable 3% AER to see monthly and total earnings. Each month’s top-up joins the balance after interest is credited.
- **Section controls.** Collapse any section and pin it to remember its state. People, Expenses and Joint account transfers start pinned. Savings starts collapsed and unpinned.
- **Colour settings.** The toolbar’s Settings cog offers previews of Original green, Black on white and White on charcoal. The calculator remembers the selection and applies it to the instructions and version history.

## Run on Windows

Download **Household Finance Calculator.exe** from the repository's Releases page and double-click it. The calculator runs locally in an Edge app window, or in your default browser if Edge is unavailable. Edits are saved in that browser profile.

## Run from source

Open `household-finance/dist/index.html` in a modern browser. To build the executable on 64-bit Windows with the .NET Framework C# compiler installed, run `.\desktop\build.ps1` in PowerShell from the repository root.

## Using the calculator

1. Enter each person's name and income. **Round** lets the calculator balance whole percentages to 100%. **Floor** and **Ceil** lock an individual's rounding direction.
2. Add expenses and choose **Joint** or the person who pays each one directly. Removing a person leaves their expenses marked **Invalid** until reassigned.
3. Read **Transfer to Joint** for each person. For example, a 60% share of £1,000 less £150 paid directly gives a £450 transfer.

## Updating the version history

For each version you push, add an entry at the top of `household-finance/dist/history.html` with its GitHub push date and user-visible changes. Update the toolbar version in `index.html` and the assembly version in `desktop/Launcher.cs`, then rebuild the Windows executable.
