# Household Finance Calculator

Split shared household expenses by income and see how much each person should transfer to the joint account. A negative transfer means the person has already paid more than their share.

## Run on Windows

Download **Household Finance Calculator.exe** from the repository's Releases page and double-click it. The calculator runs locally in an Edge app window, or in your default browser if Edge is unavailable. Edits are saved in that browser profile.

## Run from source

Open `household-finance/dist/index.html` in a modern browser. To build the executable on 64-bit Windows with the .NET Framework C# compiler installed, run `.\desktop\build.ps1` in PowerShell from the repository root.

## Using the calculator

1. Enter each person's name and income. **Round** lets the calculator balance whole percentages to 100%. **Floor** and **Ceil** lock an individual's rounding direction.
2. Add expenses and choose **Joint** or the person who pays each one directly. Removing a person leaves their expenses marked **Invalid** until reassigned.
3. Read **Transfer to Joint** for each person. For example, a 60% share of £1,000 less £150 paid directly gives a £450 transfer.

## Updating the version history

For each version you push, add an entry at the top of `household-finance/dist/history.html` describing the user-visible changes. Update the toolbar version in `index.html` and the assembly version in `desktop/Launcher.cs`, then rebuild the Windows executable.
