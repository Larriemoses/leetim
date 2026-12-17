// swift-tools-version: 6.1
import PackageDescription

let package = Package(
    name: "LeetimMeetingCompanion",
    platforms: [.macOS(.v15)],
    products: [.executable(name: "LeetimMeetingCompanion", targets: ["LeetimMeetingCompanion"])],
    dependencies: [
        .package(url: "https://github.com/FluidInference/FluidAudio.git", exact: "0.18.7"),
    ],
    targets: [
        .executableTarget(
            name: "LeetimMeetingCompanion",
            dependencies: [
                .product(name: "FluidAudio", package: "FluidAudio"),
            ],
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
