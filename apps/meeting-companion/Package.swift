// swift-tools-version: 6.1
import PackageDescription

let package = Package(
    name: "LeetimMeetingCompanion",
    platforms: [.macOS(.v15)],
    products: [.executable(name: "LeetimMeetingCompanion", targets: ["LeetimMeetingCompanion"])],
    targets: [
        .executableTarget(
            name: "LeetimMeetingCompanion",
            path: "Sources",
            swiftSettings: [.swiftLanguageMode(.v6)]
        ),
        .testTarget(
            name: "LeetimMeetingCompanionTests",
            dependencies: ["LeetimMeetingCompanion"],
            path: "Tests"
        ),
    ]
)
