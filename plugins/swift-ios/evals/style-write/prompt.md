---
max_turns: 8
allowed_tools: [Read, Glob, Grep, Skill]
---
Can you clean up this Swift file for me before I push? Our types use the RX prefix. Just give me the revised file.

```swift
import UIKit
import Combine

/// A card that shows a listing.
class RXListingCard: UIView, UITextFieldDelegate {
    // title label
    var titleLabel = UILabel()
    var onTap: (() -> Void)?
    var cancellables = Set<AnyCancellable>()
    var enabled = true

    init(viewModel: RXListingViewModel) {
        super.init(frame: .zero)
        titleLabel.font = .systemFont(ofSize: 16)
        addSubview(titleLabel)
        titleLabel.frame = CGRect(x: 0, y: 0, width: 120, height: 44)
        layer.cornerRadius = 8
        viewModel.$title.sink { text in
            self.titleLabel.text = text
        }.store(in: &cancellables)
        let tap = UIAction { _ in self.onTap!() }
        addGestureRecognizer(UITapGestureRecognizer())
        // old approach
        // titleLabel.textColor = .red
    }

    required init?(coder: NSCoder) { fatalError() }

    func textFieldShouldReturn(_ tf: UITextField) -> Bool { true }
}
```
